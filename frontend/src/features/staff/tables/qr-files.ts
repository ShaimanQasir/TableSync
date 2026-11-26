/** Saving and printing a QR picture, whether it is a Cloudinary address or a data: URL. */

export async function downloadImage(imageUrl: string, fileName: string): Promise<void> {
  try {
    // A cross-origin image ignores the `download` attribute, so fetch it and download the local copy.
    const blob = await (await fetch(imageUrl)).blob();
    const href = URL.createObjectURL(blob);
    const link = Object.assign(document.createElement('a'), { href, download: fileName });
    link.click();
    URL.revokeObjectURL(href);
  } catch {
    window.open(imageUrl, '_blank', 'noopener');
  }
}

/** Opens a small window with one table card and prints it. Built with DOM nodes, so a table label can never inject markup. */
export function printCard(imageUrl: string, title: string, subtitle: string): void {
  const page = window.open('', '_blank', 'width=480,height=640');
  if (!page) return;
  const { document: doc } = page;
  doc.title = title;
  doc.body.style.cssText = 'font-family:sans-serif;text-align:center;padding:32px;margin:0';
  const text = (tag: 'h1' | 'p', value: string) => Object.assign(doc.createElement(tag), { textContent: value });
  const image = Object.assign(doc.createElement('img'), { alt: `QR code, ${title}` });
  image.style.width = '320px';
  image.onload = () => page.print();
  doc.body.append(text('h1', title), image, text('p', subtitle), text('p', 'Scan to order and pay'));
  image.src = imageUrl;
}
