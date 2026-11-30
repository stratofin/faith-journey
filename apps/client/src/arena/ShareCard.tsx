import { useEffect, useRef, useState } from 'react';
import { ROLES, isRoleId, travelerCard, type ArenaSettlement, type PlayerRunStats, type RoleId, type StageDef } from '@faith/shared';
import { t } from '../i18n';

/** 圖卡大小：4:5，適合 IG 貼文與 Threads */
const W = 1080;
const H = 1350;
const FONT = '"PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif';

/** 遊戲的網址（去掉 ?debug 之類的參數） */
const gameUrl = () => `${location.origin}${location.pathname}`.replace(/index\.html$/, '');

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

/** 一行字太長時，依寬度斷成幾行 */
function wrap(g: CanvasRenderingContext2D, text: string, width: number): string[] {
  const out: string[] = [];
  let line = '';
  for (const ch of text) {
    if (g.measureText(line + ch).width > width && line) {
      out.push(line);
      line = ch;
    } else line += ch;
  }
  if (line) out.push(line);
  return out;
}

/** 畫一張像素風的旅人圖卡：上面是雨夜，往下慢慢變成破曉的金黃，中間站著這一趟的角色 */
async function drawCard(canvas: HTMLCanvasElement, opts: { role: RoleId | null; run: PlayerRunStats; stage: StageDef; level: number; seconds: number; name: string }) {
  const g = canvas.getContext('2d')!;
  canvas.width = W;
  canvas.height = H;
  g.imageSmoothingEnabled = false;
  const label = opts.role ? ROLES[opts.role].label : t('旅人');
  const card = travelerCard(opts.run, label);

  // 夜到晨光：一階一階的色帶（像素風，不用平滑漸層）
  const bands = ['#1b2140', '#232a4d', '#2f3557', '#46496a', '#6e6377', '#a5817a', '#d6a27c', '#efc386', '#f5d58a', '#fbe6b4', '#fff4df'];
  const bh = Math.ceil(H / bands.length);
  bands.forEach((c, i) => {
    g.fillStyle = c;
    g.fillRect(0, i * bh, W, bh);
  });
  // 上半部的雨
  g.fillStyle = 'rgba(191,227,240,0.32)';
  for (let i = 0; i < 90; i++) {
    const x = (i * 397) % W;
    const y = (i * 613) % 520;
    g.fillRect(Math.floor(x / 6) * 6, Math.floor(y / 6) * 6, 6, 24);
  }
  // 地面
  g.fillStyle = '#9fc292';
  g.fillRect(0, 900, W, 60);
  g.fillStyle = '#88af7e';
  for (let x = 0; x < W; x += 36) g.fillRect(x + ((x / 36) % 3) * 6, 906, 12, 6);

  // 角色：腳下一圈暖光
  g.fillStyle = 'rgba(245,180,90,0.35)';
  for (const [r, a] of [[210, 0.18], [160, 0.22], [110, 0.3]] as const) {
    g.fillStyle = `rgba(245,190,100,${a})`;
    g.beginPath();
    g.ellipse(W / 2, 880, r, r * 0.42, 0, 0, Math.PI * 2);
    g.fill();
  }
  try {
    const img = await loadImage(`pixel/role-${opts.role ?? 'villager'}.png`);
    const scale = 3; // 圖本身已經放大 4 倍，再放大 3 倍 = 每個像素 12×12
    g.drawImage(img, W / 2 - (img.width * scale) / 2, 912 - img.height * scale, img.width * scale, img.height * scale);
  } catch {
    // 圖載入失敗就只畫文字
  }

  // 文字
  g.textAlign = 'center';
  g.fillStyle = '#fff4df';
  g.font = `600 34px ${FONT}`;
  g.fillText(t('信心之旅：直到晨光來臨'), W / 2, 90);
  g.font = `400 28px ${FONT}`;
  g.fillStyle = 'rgba(255,244,223,0.8)';
  g.fillText(t('{0}・第 {1} 級・{2} 分 {3} 秒', { 0: opts.stage.title, 1: opts.level, 2: Math.floor(opts.seconds / 60), 3: opts.seconds % 60 }), W / 2, 140);

  g.fillStyle = '#fff4df';
  g.font = `400 40px ${FONT}`;
  g.fillText(t('{0}，這一趟的你是', { 0: opts.name }), W / 2, 250);
  g.font = `800 64px ${FONT}`;
  const titleLines = wrap(g, `「${card.title}」`, W - 140);
  titleLines.forEach((t, i) => g.fillText(t, W / 2, 340 + i * 80));

  // 數字
  g.font = `500 34px ${FONT}`;
  g.fillStyle = 'rgba(255,244,223,0.92)';
  card.lines.forEach((t, i) => g.fillText(`・${t}`, W / 2, 360 + titleLines.length * 80 + i * 50));

  // 短句與網址（下半部是淺色，用深色字）
  g.fillStyle = '#4a3b32';
  g.font = `700 46px ${FONT}`;
  wrap(g, card.quote.text, W - 160).forEach((t, i) => g.fillText(t, W / 2, 1060 + i * 60));
  g.font = `400 28px ${FONT}`;
  g.fillStyle = '#7a5a42';
  g.fillText(t('一起走一趟 →'), W / 2, 1230);
  g.font = `600 30px ${FONT}`;
  g.fillText(gameUrl(), W / 2, 1275);
  return card;
}

/** 結算畫面的「旅人圖卡」：預覽、存成圖片、分享 */
export function ShareCard({ settlement, myId, stage, onClose }: { settlement: ArenaSettlement; myId: string; stage: StageDef; onClose: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const me = settlement.players?.find((p) => p.id === myId) ?? settlement.players?.[0];

  useEffect(() => {
    if (!me || !canvas.current) return;
    let alive = true;
    void drawCard(canvas.current, {
      role: isRoleId(me.role) ? me.role : null,
      run: me.run,
      stage,
      level: settlement.level ?? 1,
      seconds: settlement.stats.seconds,
      name: me.name,
    }).then((card) => {
      if (!alive || !canvas.current) return;
      setTitle(card.title);
      setUrl(canvas.current.toDataURL('image/png'));
    });
    return () => {
      alive = false;
    };
  }, [me, stage, settlement]);

  const file = async () => {
    const blob = await new Promise<Blob | null>((r) => canvas.current?.toBlob(r, 'image/png'));
    return blob ? new File([blob], t('信心之旅-旅人圖卡.png'), { type: 'image/png' }) : null;
  };
  const save = () => {
    if (!url) return;
    const a = document.createElement('a');
    a.href = url;
    a.download = t('信心之旅-旅人圖卡.png');
    a.click();
  };
  const share = async () => {
    const f = await file();
    const data = { files: f ? [f] : [], text: t('這一趟的我是「{0}」｜信心之旅：直到晨光來臨', { 0: title }), url: gameUrl() };
    if (f && navigator.canShare?.({ files: [f] })) await navigator.share(data).catch(() => {});
    else if (navigator.share) await navigator.share({ text: data.text, url: data.url }).catch(() => {});
    else save();
  };

  if (!me) return null;
  return (
    <div className="panel-backdrop share-backdrop" onClick={onClose}>
      <div className="panel share-panel" data-testid="share-card" onClick={(e) => e.stopPropagation()}>
        <canvas ref={canvas} hidden />
        {url ? <img className="share-preview" src={url} alt={t('旅人圖卡：{0}', { 0: title })} /> : <p>{t('畫圖卡中…')}</p>}
        <div className="panel-buttons">
          <button className="panel-confirm" data-action="share-save" onClick={save} disabled={!url}>
            {t('存成圖片')}
          </button>
          {typeof navigator.share === 'function' && (
            <button className="panel-confirm" data-action="share-send" onClick={share} disabled={!url}>
              {t('分享')}
            </button>
          )}
          <button className="btn-link" data-action="share-close" onClick={onClose}>
            {t('關閉')}
          </button>
        </div>
      </div>
    </div>
  );
}
