import { useEffect, useState, useSyncExternalStore } from 'react';
import { audio } from './engine';
import type { SfxId } from './sfx';
import { SONGS, type SongId } from './songs';
import { getSoundSettings, setSoundSettings, subscribeSound } from './soundSettings';
import { t } from '../i18n';

export const useSoundSettings = () => useSyncExternalStore(subscribeSound, getSoundSettings);

/** 試聽用的音效（依照遊戲裡會遇到的順序） */
const SAMPLES: { id: SfxId; label: string }[] = [
  { id: 'dispel', label: t('黑影散去') },
  { id: 'lantern', label: t('提燈') },
  { id: 'dash', label: t('衝刺') },
  { id: 'refuse', label: t('拒絕') },
  { id: 'gong', label: t('敲鑼') },
  { id: 'burst', label: t('晨光') },
  { id: 'hurt', label: t('受傷') },
  { id: 'revive', label: t('扶起') },
  { id: 'pickup', label: t('麵包') },
  { id: 'scripture', label: t('聖經') },
  { id: 'rescued', label: t('救出') },
  { id: 'objective', label: t('完成目標') },
  { id: 'block', label: t('擋下石頭') },
  { id: 'jesusStop', label: t('拉比J停下') },
  { id: 'light', label: t('光點') },
  { id: 'levelup', label: t('升級') },
  { id: 'upgrade', label: t('選升級') },
  { id: 'complete', label: t('走完這一趟') },
];

const PREVIEW: { id: SongId; where: string }[] = [
  { id: 'dawn', where: t('標題、結算、破曉') },
  { id: 'field', where: t('第一章') },
  { id: 'listen', where: t('停下來聽人說話') },
  { id: 'road', where: t('特別關卡') },
];

/**
 * 聲音設定：音樂與音效的音量、全部靜音，以及試聽。
 * 試聽音樂會暫時換掉現在的背景音樂，關掉面板時換回來。
 */
export function SoundPanel() {
  const s = useSoundSettings();
  const [trying, setTrying] = useState<SongId | null>(null);
  const [tension, setTension] = useState(false);
  const [rain, setRain] = useState(false);

  useEffect(() => {
    const before = audio.song;
    return () => {
      audio.setIntensity(0);
      audio.setRain(0);
      audio.setSong(before);
    };
  }, []);

  return (
    <div className="sound-panel" data-testid="sound-panel">
      <label className="touch-slider">
        <span>
          {t('背景音樂')} <b>{Math.round(s.music * 100)}%</b>
        </span>
        <input type="range" min={0} max={1} step={0.05} value={s.music} data-sound="music" onChange={(e) => setSoundSettings({ music: Number(e.target.value) })} />
      </label>
      <label className="touch-slider">
        <span>
          {t('音效')} <b>{Math.round(s.sfx * 100)}%</b>
        </span>
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={s.sfx}
          data-sound="sfx"
          onChange={(e) => setSoundSettings({ sfx: Number(e.target.value) })}
          onPointerUp={() => audio.play('dispel')}
        />
      </label>
      <label className="sound-mute">
        <input type="checkbox" checked={s.muted} data-sound="muted" onChange={(e) => setSoundSettings({ muted: e.target.checked })} /> {t('全部靜音')}
      </label>

      <h3>{t('試聽音樂')}</h3>
      <div className="sound-grid">
        {PREVIEW.map((p) => (
          <button
            key={p.id}
            className={`sound-try ${trying === p.id ? 'on' : ''}`}
            data-song={p.id}
            onClick={() => {
              setTrying(p.id);
              audio.setSong(p.id);
            }}
          >
            {SONGS[p.id].title}
            <small>{p.where}</small>
          </button>
        ))}
        <button
          className={`sound-try ${tension ? 'on' : ''}`}
          data-action="try-tension"
          onClick={() => {
            audio.setIntensity(tension ? 0 : 1);
            setTension(!tension);
          }}
        >
          {tension ? t('危險：開') : t('危險：關')}
          <small>{t('黑影很多、拉比J停下來時')}</small>
        </button>
        <button
          className={`sound-try ${rain ? 'on' : ''}`}
          data-action="try-rain"
          onClick={() => {
            audio.setRain(rain ? 0 : 1);
            setRain(!rain);
          }}
        >
          {rain ? t('雨聲：開') : t('雨聲：關')}
          <small>{t('第一章的雨夜，越接近天亮雨越小')}</small>
        </button>
      </div>

      <h3>{t('試聽音效')}</h3>
      <div className="sound-grid small">
        {SAMPLES.map((x) => (
          <button key={x.id} className="sound-try" data-sfx={x.id} onClick={() => audio.play(x.id)}>
            {x.label}
          </button>
        ))}
      </div>
      <p className="panel-note">{t('音樂與音效都是遊戲即時合成的原創作品。手機若開著靜音模式（側邊的靜音開關），可能聽不到聲音。設定會記在這台裝置的瀏覽器裡。')}</p>
    </div>
  );
}
