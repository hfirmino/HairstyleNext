import { HAIR } from "../lib/avatars.ts";

const TONE = { hair: "#4a2f27", shine: "#8a6152", skin: "#eec3a6", shade: "#d9a586", shirt: "#7d9fb0" };

/** Avatar neutro, sempre com o mesmo rosto, que mostra o cabelo de um corte. */
export function Avatar({ id }: { id: string }) {
  const hair = HAIR[id];
  if (!hair) return null;
  const thin = { fill: "none", strokeLinecap: "round", strokeLinejoin: "round" } as const;
  return (
    <svg className="avatar" viewBox="8 0 84 105" aria-hidden="true">
      {hair.back && <path d={hair.back} fill={TONE.hair} />}
      <path d="M12 110 C12 92 28 88 42 85 L58 85 C72 88 88 92 88 110Z" fill={TONE.shirt} />
      <path d="M42 68 L42 86 C45 92 55 92 58 86 L58 68Z" fill={TONE.shade} />
      {hair.sides && <path d={hair.sides} fill={TONE.hair} />}
      <ellipse cx="29.5" cy="53" rx="3.5" ry="5.5" fill={TONE.shade} />
      <ellipse cx="70.5" cy="53" rx="3.5" ry="5.5" fill={TONE.shade} />
      <path d="M30 46 C30 14 70 14 70 46 C70 66 60 77 50 77 C40 77 30 66 30 46Z" fill={TONE.skin} />
      <g {...thin} stroke={TONE.shade} strokeWidth="1.6">
        <path d="M50 53 L48.5 60 L51 60.5 M45 67.5 C48 69 52 69 55 67.5" />
      </g>
      <path d="M38 47.5 L45 47 M55 47 L62 47.5" {...thin} stroke={TONE.hair} strokeWidth="1.6" />
      <circle cx="41.5" cy="52.5" r="1.7" fill={TONE.hair} />
      <circle cx="58.5" cy="52.5" r="1.7" fill={TONE.hair} />
      {hair.fade && <path d={hair.fade} fill={TONE.hair} opacity="0.55" />}
      <path d={hair.front} fill={TONE.hair} />
      {hair.curls && (
        <>
          <path d={hair.curls} {...thin} stroke={TONE.hair} strokeWidth="11" strokeDasharray="0 7" />
          <path d={hair.curls} {...thin} stroke={TONE.shine} strokeWidth="2.4" strokeDasharray="0 7" />
        </>
      )}
      {hair.lines && <path d={hair.lines} {...thin} stroke={TONE.shine} strokeWidth="1.2" />}
    </svg>
  );
}
