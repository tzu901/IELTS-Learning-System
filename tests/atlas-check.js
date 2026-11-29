async page => {
  const context = page.context();
  const atlas = context.pages().find(tab => tab.url().includes("127.0.0.1:8792/index.html"));
  if (!atlas) throw new Error("Open the local Atlas test page on port 8792.");
  await atlas.bringToFront();
  await atlas.getByRole("button",{name:/练习记录/}).click();
  const recorded = atlas.getByText(/A Brief History of Tea/).filter({visible:true}).first();
  await recorded.waitFor({state:"visible",timeout:10000});
  return "The submitted Atlas reading practice appeared in the history screen.";
}
