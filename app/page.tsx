import dynamic from "next/dynamic";

const CanvasScene = dynamic(() => import("@/components/CanvasScene"), {
  ssr: false
});

export default function Page() {
  return (
    <main className="page">
      <div className="content">
        <h1 className="title">Urban Dawn Splash</h1>
        <p className="subtitle">Vibrant teal and golden sunrise freshness</p>
      </div>
      <CanvasScene />
    </main>
  );
}
