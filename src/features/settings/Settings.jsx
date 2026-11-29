import {useCallback, useEffect, useRef, useState} from "react";
import {ExternalLink} from "../../shared/components/StudyManagementPage.jsx";

export function Settings({ ui, tr }) {
  const { prefs } = ui;
  const [saving, setSaving] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [preview, setPreview] = useState(null);
  const [restored, setRestored] = useState(0);
  const [backups,setBackups]=useState([]);
  const importInput = useRef(null);
  const importVersion = useRef(0);

  useEffect(() => () => { importVersion.current += 1; }, []);
  const refresh=useCallback(async()=>setBackups((await ui.backups()).backups),[ui.backups]);
  useEffect(()=>{refresh().catch(()=>{});},[refresh]);

  async function submit(event) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setSaving(true);
    try {
      await ui.save("settings", { ...prefs, exam: data.get("exam"), hours: Number(data.get("hours")), target: Number(data.get("target")) }, "preferences");
      ui.message(tr("saved"));
    } catch (error) {
      ui.message(error.message, true);
    } finally {
      setSaving(false);
    }
  }

  async function createBackup() {
    setSaving(true);
    try {
      await ui.createBackup();
      await refresh();
      ui.message(tr("saved"));
    } catch (error) {
      ui.message(error.message, true);
    } finally {
      setSaving(false);
    }
  }

  async function readBackup(event) {
    const input = event.currentTarget;
    const file = input.files[0];
    input.value = "";
    if (!file) return;
    setPreview(null);
    const version = ++importVersion.current;
    try {
      const backup = await file.text().then(JSON.parse).catch(() => null);
      if (backup?.app !== "ielts-study-desk" || ![1, 2].includes(backup.version) || !Array.isArray(backup.records)) throw new Error(tr("badBackup"));
      const { generation } = await ui.snapshot();
      if (version === importVersion.current) setPreview({ backup, expected: generation, filename: file.name });
    } catch (error) {
      if (version === importVersion.current) ui.message(error.message, true);
    }
  }

  async function restoreBackup() {
    setRestoring(true);
    try {
      await ui.restore(preview.name || preview.backup, preview.expected);
      setPreview(null);
      setRestored(count => count + 1);
      await refresh().catch(()=>{});
      ui.message(tr("saved"));
    } catch (error) {
      ui.message(error.message, true);
    } finally {
      setRestoring(false);
    }
  }

  return <div className="management-grid">
    <section className="ui-panel management-panel">
      <h2>{tr("options")}</h2>
      <p className="ui-muted">{ui.t("Study data is stored on this device.","學習資料儲存在這台裝置。")}</p>
      <form id="preferences" className="management-form" key={restored} onSubmit={submit}>
        <label>{tr("exam")}<input className="ui-field" type="date" name="exam" defaultValue={prefs.exam} max="2027-05-31" required /></label>
        <div className="management-fields">
          <label>{tr("weekHours")}<input className="ui-field" type="number" name="hours" defaultValue={prefs.hours} min="1" max="60" required /></label>
          <label>{tr("base")}<select className="ui-field" name="target" defaultValue={prefs.target}>
            <option value={7.5}>7.5</option><option value={8}>8.0</option>
          </select></label>
        </div>
        <button className="ui-button ui-primary" disabled={saving || restoring}>{tr("saveSettings")}</button>
      </form>
    </section>
    <section className="ui-panel management-panel">
      <h2>{tr("backups")}</h2>
      <div className="management-actions">
        <button className="ui-button" type="button" id="export" disabled={saving || restoring} onClick={createBackup}>{ui.t("Create SQLite backup","建立 SQLite 備份")}</button>
        <button className="ui-button" type="button" onClick={() => importInput.current.click()} disabled={restoring}>{tr("import")}</button>
        <input ref={importInput} id="import" type="file" accept=".json,application/json" onChange={readBackup} hidden />
      </div>
      <form className="management-form" onSubmit={async event=>{
        event.preventDefault();
        const name=new FormData(event.currentTarget).get("backup");
        if(!name)return;
        try {
          const {generation}=await ui.snapshot();
          setPreview({name,filename:name,expected:generation});
        } catch(error){ui.message(error.message,true);}
      }}>
        <label>{ui.t("Local backups","本機備份")}<select className="ui-field" name="backup" disabled={!backups.length || restoring}>
          {backups.length===0 && <option>{ui.t("No backups yet","尚無備份")}</option>}
          {backups.map(backup=><option key={backup.name} value={backup.name}>{backup.name}</option>)}
        </select></label>
        <button className="ui-button" type="submit" disabled={!backups.length || restoring}>{ui.t("Choose backup","選擇還原備份")}</button>
      </form>
      <div className="management-restore" id="restore-preview" hidden={!preview}>
        {preview && <>
          <h3>{tr("apply")}</h3>
          <p className="break-all">{preview.filename}{preview.backup && ` · ${preview.backup.records.length} ${tr("entries")}`}</p>
          <div className="management-actions">
            <button className="ui-button ui-primary" type="button" id="approve-restore" onClick={restoreBackup} disabled={restoring || saving}>{tr("restore")}</button>
            <button className="ui-button" type="button" id="cancel-restore" onClick={() => setPreview(null)} disabled={restoring}>{tr("cancel")}</button>
          </div>
        </>}
      </div>
      <details className="management-atlas">
        <summary>{tr("atlasBackup")}</summary>
        <p className="ui-muted">{tr("atlasBody")}</p>
        <ExternalLink href="/atlas/index.html">{tr("openAtlas")}</ExternalLink>
      </details>
    </section>
  </div>;
}
