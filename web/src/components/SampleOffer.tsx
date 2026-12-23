import { momentOf } from "../../../shared/actions.ts";
import { useStore } from "../context.tsx";
import { usePrefs } from "../prefs.tsx";
import { sampleWorkspace } from "../sample.ts";
import { useToast } from "./Toasts.tsx";

/** What a new person sees: an empty loom, and a way to look at a full one. */
export function SampleOffer() {
  const store = useStore();
  const { t, lang } = usePrefs();
  const toast = useToast();
  return (
    <div className="empty is-loom">
      <div className="warp" aria-hidden="true" />
      <h2>{t.sample.title}</h2>
      <p>{t.sample.text}</p>
      <button
        type="button"
        className="button"
        onClick={() => {
          const takeBack = store.run(...sampleWorkspace(lang, momentOf().today));
          toast({ text: t.sample.loaded, action: { label: t.common.undo, run: takeBack } });
        }}
      >
        {t.sample.load}
      </button>
    </div>
  );
}
