import {useId, useLayoutEffect, useRef, useState} from "react";
import {vocabularyKey} from "../../../web/model.mjs";

const wordFields = [
  ["cue", "word", 160, true], ["answer", "definition", 360, true], ["example", "example", 600],
  ["phrase", "phrase", 240], ["source", "source", 240],
];

export function WordDialog({ row, prefill, bank, t, save, onSaved, onClose }) {
  const dialog = useRef(null);
  const submitting = useRef(false);
  const heading = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useLayoutEffect(() => {
    const element = dialog.current;
    element.showModal();
    element.querySelector(prefill ? "[name=answer]" : "[name=cue]").focus();
  }, []);

  async function submit(event) {
    event.preventDefault();
    if (submitting.current) return;
    const fields = Object.fromEntries(Array.from(new FormData(event.currentTarget), ([key, value]) => [key, value.trim()]));
    if (!fields.cue || !fields.answer) return setError(t("required"));
    if (bank.some(item => item.id !== row?.id && vocabularyKey(item.data.cue) === vocabularyKey(fields.cue))) {
      return setError(t("duplicate"));
    }
    submitting.current = true;
    setBusy(true);
    setError("");
    try {
      await save("error", { ...(row?.data || { skill: "Vocabulary", deck: "personal", vocabNew: true }), ...fields }, row?.id);
      if (dialog.current?.open) {
        dialog.current.close();
        onSaved(row);
      }
    } catch (failure) {
      setError(failure.message);
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  return <dialog ref={dialog} className="word-dialog ui-panel" aria-labelledby={heading} onClose={onClose}
    onCancel={event => { if (submitting.current) event.preventDefault(); }}>
    <h2 id={heading}>{t(row ? "edit" : "add")}</h2>
    <form onSubmit={submit} className="grid gap-3">
      {wordFields.map(([name, key, maxLength, required]) => <label className="grid min-w-0 gap-1.5" key={name}>
        <span>{t(key)} {!required && <small className="ui-muted">{t("optional")}</small>}</span>
        <input className="ui-field" name={name} defaultValue={row?.data[name] || prefill?.[name] || ""} maxLength={maxLength} required={required} />
      </label>)}
      {error && <p data-form-status role="alert" className="vocab-error">{error}</p>}
      <div className="mt-1 flex flex-wrap gap-2">
        <button className="ui-button ui-primary primary" disabled={busy}>{t("save")}</button>
        <button className="ui-button" type="button" data-close disabled={busy} onClick={() => dialog.current.close()}>{t("cancel")}</button>
      </div>
    </form>
  </dialog>;
}
