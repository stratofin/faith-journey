import { useCallback, useEffect, useRef, useState } from 'react';
import { bus, type DialogPayload } from '../bridge/EventBus';
import { t } from '../i18n';

/** 對話框。每一句都標示來源：經文會附出處，創作內容會標明是創作。 */
export function DialogBox() {
  const [dialog, setDialog] = useState<DialogPayload | null>(null);
  const [index, setIndex] = useState(0);
  const state = useRef({ dialog, index });
  state.current = { dialog, index };

  const advance = useCallback(() => {
    const { dialog: d, index: i } = state.current;
    if (!d) return;
    if (i + 1 < d.lines.length) {
      setIndex(i + 1);
    } else {
      setDialog(null);
      bus.emit('dialog:closed', { id: d.id });
    }
  }, []);

  useEffect(() => {
    const offs = [
      bus.on('dialog:open', (d) => {
        setDialog(d);
        setIndex(0);
      }),
      bus.on('dialog:advance', advance),
    ];
    return () => offs.forEach((off) => off());
  }, [advance]);

  if (!dialog) return null;
  const line = dialog.lines[index]!;

  return (
    <div className="dialog" onPointerDown={advance}>
      <p className="dialog-speaker">{dialog.speaker}</p>
      <p className="dialog-line">{line.text}</p>
      <p className="dialog-meta">
        <span>{line.source === 'scripture' ? t('依據經文 · {0}', { 0: line.reference }) : t('遊戲創作內容')}</span>
        <span>
          {index + 1} / {dialog.lines.length} {t('· 點一下繼續')}
        </span>
      </p>
    </div>
  );
}
