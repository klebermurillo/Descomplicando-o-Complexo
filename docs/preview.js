"use strict";

(() => {
  const report = message => parent.postMessage({type: "curso-lab-error", message}, "*");
  window.addEventListener("error", event => report(event.message || "Verifique o código."));
  window.addEventListener("unhandledrejection", event => report(String(event.reason)));
  try {
    const meta = document.querySelector('meta[name="curso-lab"]');
    const {css, js, stored} = JSON.parse(decodeURIComponent(meta.content));
    meta.remove();
    const values = Object.assign(Object.create(null), stored);
    const save = () => parent.postMessage({type: "curso-lab-storage", value: JSON.stringify(values)}, "*");
    const storage = {
      get length() { return Object.keys(values).length; },
      key(index) { return Object.keys(values)[index] ?? null; },
      getItem(key) { key = String(key); return Object.prototype.hasOwnProperty.call(values, key) ? values[key] : null; },
      setItem(key, value) { values[String(key)] = String(value); save(); },
      removeItem(key) { delete values[String(key)]; save(); },
      clear() { Object.keys(values).forEach(key => delete values[key]); save(); }
    };
    Object.defineProperty(window, "localStorage", {value: storage});
    const cssUrl = URL.createObjectURL(new Blob([css], {type: "text/css"}));
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = cssUrl;
    link.onload = link.onerror = () => URL.revokeObjectURL(cssUrl);
    document.head.append(link);
    const jsUrl = URL.createObjectURL(new Blob([js], {type: "text/javascript"}));
    const script = document.createElement("script");
    script.src = jsUrl;
    script.onload = script.onerror = () => URL.revokeObjectURL(jsUrl);
    document.body.append(script);
  } catch (error) { report(error.message); }
})();
