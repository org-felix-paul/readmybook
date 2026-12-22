// Small helpers for the page: elements, messages, questions.
export const $ = (id) => document.getElementById(id);

/** el("button", { class: "x", onclick }, "text", child) */
export function el(tag, attributes = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (value === undefined || value === false) continue;
    if (name.startsWith("on") || name === "value" || name === "disabled") node[name] = value;
    else node.setAttribute(name, value === true ? "" : value);
  }
  node.append(...children.filter((child) => child !== null && child !== undefined));
  return node;
}

let timer;
export function toast(message) {
  $("toast").textContent = message;
  clearTimeout(timer);
  timer = setTimeout(() => { $("toast").textContent = ""; }, 4500);
}

/**
 * Asks with big buttons instead of the browser's own dialog.
 * @param {string} message
 * @param {{ id: string, label: string, style?: string }[]} options
 * @param {{ input?: string, inputLabel?: string }} [more]  with `input` the text field is shown
 * @returns {Promise<{ id: string, text: string } | null>}
 */
export function ask(message, options, { input, inputLabel } = {}) {
  const dialog = $("question");
  const field = $("question-input");
  $("question-text").textContent = message;
  field.hidden = input === undefined;
  field.value = input ?? "";
  field.setAttribute("aria-label", inputLabel ?? "");
  $("question-buttons").replaceChildren(
    ...options.map(({ id, label, style }) => el("button", { class: `wide ${style ?? ""}`, value: id }, label)),
    el("button", { class: "wide quiet", type: "submit", value: "" }, "Abbrechen"),
  );
  dialog.returnValue = "";
  dialog.showModal();
  if (input !== undefined) field.focus();
  return new Promise((resolve) => {
    dialog.addEventListener("close", () =>
      resolve(dialog.returnValue ? { id: dialog.returnValue, text: field.value.trim() } : null), { once: true });
  });
}

export const formatTime = (seconds) =>
  `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
