import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { writeFileSync } from "node:fs";
const doc = await PDFDocument.create();
const page = doc.addPage([612, 792]);
const font = await doc.embedFont(StandardFonts.Helvetica);
page.drawText("Hello editable world", { x: 72, y: 700, size: 18, font, color: rgb(0.1, 0.1, 0.1) });
page.drawText("Second line here", { x: 72, y: 660, size: 14, font, color: rgb(0.1, 0.1, 0.1) });
writeFileSync("/home/z/my-project/work/v11612/test-text.pdf", await doc.save());
console.log("pdf written");
