import "./style.css";
import "./members.css";
import Shell from "./shell";
export const metadata = { title: "Inkmark — Independent journal" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Shell>{children}</Shell>
      </body>
    </html>
  );
}
