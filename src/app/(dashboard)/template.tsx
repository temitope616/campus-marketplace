/** Re-mounts on every navigation, so each page fades up gently (see .cc-page in globals.css). */
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="cc-page">{children}</div>;
}
