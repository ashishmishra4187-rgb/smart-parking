import { useEffect, useRef, useState } from "react";

interface Reader { detect(frame: HTMLVideoElement): Promise<{ rawValue: string }[]> }
type ReaderConstructor = new (options: { formats: string[] }) => Reader;

export default function VehicleCamera({ onMarker }: { onMarker: (value: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [enabled, setEnabled] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    if (!enabled) return;
    let closed = false;
    let stream: MediaStream | undefined;
    let timer: ReturnType<typeof setTimeout>;
    async function scan() {
      try {
        const Detector = (window as Window & { BarcodeDetector?: ReaderConstructor }).BarcodeDetector;
        if (!Detector) throw new Error("QR scanning is unavailable in this browser. CCTV guidance stays active.");
        const reader = new Detector({ formats: ["qr_code"] });
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
        if (closed || !video.current) { stream.getTracks().forEach(t => t.stop()); return; }
        const frame = video.current;
        frame.srcObject = stream;
        await frame.play();
        async function read() {
          if (closed) return;
          try {
            const codes = await reader.detect(frame);
            if (!closed) codes.forEach(code => onMarker(code.rawValue));
          } catch { /* A camera frame can be unavailable during focus changes. */ }
          if (!closed) timer = setTimeout(read, 500);
        }
        await read();
      } catch (e) {
        if (!closed) { setMessage(e instanceof Error ? e.message : "Camera unavailable."); setEnabled(false); }
      }
    }
    void scan();
    return () => { closed = true; clearTimeout(timer); stream?.getTracks().forEach(t => t.stop()); };
  }, [enabled, onMarker]);
  return <div><button onClick={() => { setMessage(""); setEnabled(!enabled); }}>{enabled ? "Stop vehicle camera" : "Use vehicle camera"}</button>
    {enabled && <><video ref={video} muted playsInline style={{width:"100%",maxWidth:320}}/><p>Point the camera toward a marked parking checkpoint.</p></>}
    {message && <p role="status">{message}</p>}</div>;
}
