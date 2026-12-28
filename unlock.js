// Password and decryption key live only in this page. No secret is sent to the server.
(() => {
  const main = document.querySelector("main");
  document.querySelector("nav").hidden = true;
  main.innerHTML = `<form class="card pad" style="max-width:430px;margin:10vh auto">
 <img src="icon-192.png" width="54" height="54" alt="" style="border-radius:14px">
 <h1>ARE Studio</h1><p>Private study library · V2</p>
 <label>Library password<input required type="password" autocomplete="current-password" autocapitalize="none" spellcheck="false"></label>
 <button class="primary">Unlock library</button><p role="status" aria-live="polite"></p>
 </form>`;
  const form = main.querySelector("form"),
    status = form.querySelector("[role=status]");
  const encode = (s) => new TextEncoder().encode(s);
  let key, locations;
  async function get(name) {
    const res = await fetch(name);
    if (!res.ok) throw Error("Download failed");
    return new Uint8Array(await res.arrayBuffer());
  }
  function decrypt(name, bytes) {
    return crypto.subtle.decrypt(
      {
        name: "AES-GCM",
        iv: bytes.subarray(0, 12),
        additionalData: encode(name),
      },
      key,
      bytes.subarray(12),
    );
  }
  // Retain only two recent encrypted parts in memory. Persist ciphertext for offline use.
  const parts = new Map();
  async function part(name) {
    if (!parts.has(name)) {
      if (parts.size >= 2) parts.delete(parts.keys().next().value);
      parts.set(
        name,
        get(name).catch((error) => {
          parts.delete(name);
          throw error;
        }),
      );
    }
    return parts.get(name);
  }
  async function show(img) {
    const path = img.dataset.media;
    try {
      const [name, offset, length] = locations[path];
      const chunk = await part(name);
      const bytes = await decrypt(
        path,
        chunk.subarray(offset, offset + length),
      );
      if (!img.isConnected) return;
      const url = URL.createObjectURL(
        new Blob([bytes], {
          type: path.endsWith(".png") ? "image/png" : "image/jpeg",
        }),
      );
      img.onload = img.onerror = () => URL.revokeObjectURL(url);
      img.src = url;
    } catch {
      const retry = document.createElement("button");
      retry.textContent = "Image unavailable · Retry";
      retry.onclick = () => {
        retry.replaceWith(img);
        show(img);
      };
      img.replaceWith(retry);
    }
  }
  const visible = new IntersectionObserver(
    (entries) => {
      for (const e of entries)
        if (e.isIntersecting) {
          visible.unobserve(e.target);
          show(e.target);
        }
    },
    { rootMargin: "350px" },
  );
  new MutationObserver((records) => {
    for (const r of records) {
      for (const n of r.removedNodes)
        n.querySelectorAll?.("img[data-media]").forEach((i) =>
          visible.unobserve(i),
        );
      for (const n of r.addedNodes)
        n.querySelectorAll?.("img[data-media]").forEach((i) =>
          visible.observe(i),
        );
    }
  }).observe(main, { childList: true, subtree: true });
  form.onsubmit = async (e) => {
    e.preventDefault();
    const button = form.querySelector("button"),
      input = form.querySelector("input");
    button.disabled = true;
    status.textContent = "Unlocking…";
    try {
      const data = await get("library.bin");
      const password = await crypto.subtle.importKey(
        "raw",
        encode(input.value.trim()),
        "PBKDF2",
        false,
        ["deriveKey"],
      );
      input.value = "";
      key = await crypto.subtle.deriveKey(
        {
          name: "PBKDF2",
          salt: data.subarray(0, 16),
          iterations: 600000,
          hash: "SHA-256",
        },
        password,
        { name: "AES-GCM", length: 256 },
        false,
        ["decrypt"],
      );
      const payload = JSON.parse(
        new TextDecoder().decode(await decrypt("library", data.subarray(16))),
      );
      locations = payload.locations;
      window.embeddedBank = payload.bank;
      window.encryptedLibrary = true;
      document.querySelector("nav").hidden = false;
      const script = document.createElement("script");
      script.src = "app.js";
      script.onerror = () => {
        status.textContent = "Unable to load app. Reload to retry.";
      };
      document.body.append(script);
    } catch (err) {
      status.textContent =
        err.name === "OperationError"
          ? "Incorrect password or damaged library."
          : "Unable to open library. Check your connection and use HTTPS.";
      button.disabled = false;
    }
  };
  if ("serviceWorker" in navigator)
    navigator.serviceWorker.register("./sw.js").catch(() => {});
})();
