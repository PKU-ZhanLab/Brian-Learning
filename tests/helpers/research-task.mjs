export async function chooseResearchTask(page, name) {
  const tasks = page.getByRole('navigation', {name:'Research tasks', exact:true});
  await tasks.getByRole('button', {name:'Research tasks', exact:true}).click();
  await tasks.getByRole('button', {name, exact:true}).click();
}
