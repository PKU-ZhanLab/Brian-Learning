"""Rebuild the separate post-2018 table collection from Europe PMC XML.
Only the listed tables and column layouts have been reviewed. No NLP, ROI
centres, subject-by-subject coordinates or inferred coordinate spaces.
Usage: python scripts/v5/build_recent.py PATH_TO_EUROPE_PMC_CACHE
"""
from pathlib import Path
import json, re, sys
import xml.etree.ElementTree as ET
import requests

# PMCID, zero-based table-wrap indices, accepted row lengths, x column
# from the end (to allow row-spans to the left), study-level reading topics.
SOURCES = [
 (10529559,[0,1,2,3],[9],3,"motor"),
 (11156930,[0],[6],3,""),
 (11780348,[0],[7,8],6,"language"),
 (11836757,[1,2],[8,9],4,""),
 (6319771,[1,2,3],[8],6,"memory working dmn"),
 (6362203,[1],[6],3,"reward"),
 (6749494,[0],[7],4,"pain language"),
 (6831726,[2],[9],4,"attention control"),
 (7005099,[1],[7],6,"pain"),
 (7008231,[0,1,2],[8,9],3,"memory"),
 (7066353,[0,1],[6,7],5,"memory"),
 (7096733,[1],[7],6,"motor"),
 (7396530,[1],[7],5,"limbic control"),
 (7399639,[0,1,2,3],[6],3,"working spatial"),
 (7599322,[1,2],[6],3,"social"),
 (7670044,[1,2,3],[6],4,"memory"),
 (7693576,[1,3,4],[9],3,"control"),
 (8777223,[0,1,2],[7],4,"memory"),
 (9804758,[0],[6],5,"reward"),
 (8146460,[1],[8],5,""),
]

def text(e):
    return ' '.join(''.join(e.itertext()).split()) if e is not None else ''

def load(root,pmc,suffix,url):
    f=root/(pmc+'.'+suffix)
    if not f.exists():
        response=requests.get('https://www.ebi.ac.uk/europepmc/webservices/rest/'+url,timeout=90)
        response.raise_for_status()
        if suffix=='json':
            result=response.json()['resultList']['result']
            row=next(x for x in result if x.get('pmcid')==pmc and x.get('source')=='MED')
            f.write_text(json.dumps(row))
        else:
            f.write_bytes(response.content)
    return f.read_bytes()

def build(root):
    root.mkdir(exist_ok=True, parents=True)
    studies=[]
    for ident,indices,widths,offset,tags in SOURCES:
        pmc="PMC"+str(ident)
        meta=json.loads(load(root,pmc,'json','search?query=PMC_ID:'+pmc+'&format=json'))
        article=ET.fromstring(load(root,pmc,'xml',pmc+'/fullTextXML'))
        lic=ET.tostring(article.find('.//license'),encoding='unicode')
        assert ('licenses/by/4.0' in lic or '(CC BY)' in lic) and 'NC' not in lic
        assert article.findtext(".//article-id[@pub-id-type='pmid']")==meta['pmid']
        study={k:meta[k] for k in ('pmid','pmcid','doi','title','authorString','journalTitle')}
        study.update(year=int(meta['pubYear']),topics=tags.split(),license='CC BY 4.0' if 'by/4.0' in lic else 'CC BY',tables=[])
        for idx in indices:
            table=article.findall('.//table-wrap')[idx]
            name=text(table.find('label')).strip('.').title()
            assert re.search('MNI|Montreal Neurological',text(table),re.I), (pmc,name)
            rows=table.findall('.//tr')
            assert re.search(r'X\s+Y\s+Z',' '.join(text(c) for r in rows[:2] for c in r),re.I)
            pts=[]
            for n,r in enumerate(rows,1):
                if len(r) not in widths:continue
                cells=[text(c).replace("−","-").replace("–","-").replace(" ","") for c in r]
                xyz=cells[-offset:][:3]
                if not all(re.fullmatch(r'-?\d{1,3}',s) for s in xyz):continue
                x,y,z=map(int,xyz)
                assert -90<=x<=90 and -126<=y<=90 and -72<=z<=108,(pmc,n,x,y,z)
                pts.append([n,x,y,z])
            assert pts,(pmc,name)
            study['tables'].append(dict(name=name,id=table.attrib['id'],points=pts))
        studies.append(study)
    return sorted(studies,key=lambda s:(-s['year'],s['pmid']))

if __name__=='__main__':
    result=build(Path(sys.argv[1]))
    dest=Path(__file__).resolve().parents[2]/'data-sources/v5/recent.json'
    dest.write_bytes((json.dumps(result,ensure_ascii=False,indent=1)+'\n').encode())
    print(len(result),'studies',sum(len(s['tables']) for s in result),'tables',sum(len(t['points']) for s in result for t in s['tables']),'rows')
