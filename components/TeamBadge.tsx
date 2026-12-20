type Props = {
  team: string;
  teamId?: string;
  size?: number;
};

export default function TeamBadge({ team, teamId, size = 44 }: Props) {
  const crest = teamId
    ? `/api/crest?teamId=${encodeURIComponent(teamId)}&team=${encodeURIComponent(team)}`
    : `/api/crest?team=${encodeURIComponent(team)}`;

  return (
    <div
      className="flex items-center justify-center overflow-hidden rounded-full bg-white shadow-2xl ring-2 ring-white/20"
      style={{ width: size, height: size, minWidth: size }}
      title={team}
    >
      <img src={crest} alt={`${team} Wappen`} className="h-full w-full bg-white p-1 object-contain" />
    </div>
  );
}
