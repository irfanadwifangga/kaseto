/** jsdom belum mengimplementasikan showModal/close pada <dialog>. */
export function stubDialog(): void {
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
  };
}
