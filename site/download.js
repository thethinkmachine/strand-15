// Hands a file to the browser to save
function download(name, data) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([data], { type: "application/octet-stream" }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 2000);
}
// A machine word, which is what goes on the program tape. file: the name of the program it was made from
const downloadWord = (file, word) => download(file.replace(/\.\w+$/, "") + ".word", word);
