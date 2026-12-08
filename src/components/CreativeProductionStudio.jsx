import { useEffect, useState } from "react";
import { auroraApiUrl } from "../lib/aurora-native";
import { AudioLines, Clapperboard, Music2, Palette, Image as ImageIcon, Download, Save, RefreshCw } from "lucide-react";

const modes = [
  { id: "image", label: "Image", icon: ImageIcon, description: "Generate an original image." },
  { id: "voiceover", label: "Voiceover", icon: AudioLines, description: "Turn approved narration into downloadable speech." },
  { id: "video", label: "Video", icon: Clapperboard, description: "Prepare a production brief and scene-by-scene storyboard." },
  { id: "music", label: "Music", icon: Music2, description: "Prepare a soundtrack brief with mood, genre and arrangement." },
  { id: "design", label: "Design", icon: Palette, description: "Prepare visual direction and hand it to the existing image creator." }
];

function CreativeProductionStudio({ authSession, projectId, onSaveBrief }) {
  const [capabilities, setCapabilities] = useState(null);
  const [loadingCapabilities, setLoadingCapabilities] = useState(true);
  const [mode, setMode] = useState("voiceover");
  const [imagePrompt, setImagePrompt] = useState("");
  const [imageAspect, setImageAspect] = useState("1:1");
  const [generatedImage, setGeneratedImage] = useState(null);
  const [imageBusy, setImageBusy] = useState(false);
  const [voiceText, setVoiceText] = useState("");
  const [voice, setVoice] = useState("jessica");
  const [audioUrl, setAudioUrl] = useState("");
  const [audioBusy, setAudioBusy] = useState(false);
  const [creditConsent, setCreditConsent] = useState(false);
  const [musicUrl, setMusicUrl] = useState("");
  const [musicBusy, setMusicBusy] = useState(false);
  const [instrumental, setInstrumental] = useState(true);
  const [videoTaskId, setVideoTaskId] = useState("");
  const [videoStatus, setVideoStatus] = useState("");
  const [videoBusy, setVideoBusy] = useState(false);
  const [videoDownloadBusy, setVideoDownloadBusy] = useState(false);
  const [videoAspect, setVideoAspect] = useState("16:9");
  const [title, setTitle] = useState("");
  const [brief, setBrief] = useState("");
  const [mood, setMood] = useState("Cinematic");
  const [genre, setGenre] = useState("Ambient");
  const [duration, setDuration] = useState("30");
  const [scenes, setScenes] = useState("");
  const [notice, setNotice] = useState("");

  const refreshCapabilities = async () => {
    setLoadingCapabilities(true);
    try {
      const response = await fetch(auroraApiUrl("/api/creative-capabilities"), { cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Creative provider status is unavailable.");
      setCapabilities(data.capabilities || {});
    } catch (error) {
      setNotice(error?.message || "Could not check creative provider status.");
    } finally { setLoadingCapabilities(false); }
  };

  useEffect(() => { refreshCapabilities(); }, []);
  useEffect(() => () => { if (audioUrl) URL.revokeObjectURL(audioUrl); if (musicUrl) URL.revokeObjectURL(musicUrl); }, [audioUrl, musicUrl]);

  const generateImage = async () => {
    if (!authSession?.access_token) { setNotice("Sign in before generating an image."); return; }
    if (!creditConsent) { setNotice("Confirm that generation may use provider credits."); return; }
    if (imagePrompt.trim().length < 8) { setNotice("Describe the image in at least 8 characters."); return; }
    setImageBusy(true); setGeneratedImage(null); setNotice("Generating your image…");
    try {
      const response = await fetch(auroraApiUrl("/api/media-generate"), {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + authSession.access_token },
        body: JSON.stringify({ prompt: imagePrompt.trim(), aspectRatio: imageAspect })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Image generation is not available.");
      if (!data.image?.data || !["image/png", "image/jpeg", "image/webp"].includes(data.image.mimeType)) throw new Error("The image service returned an unsupported image.");
      setGeneratedImage(data.image); setNotice("Image generated. Preview and download it when ready.");
    } catch (error) { setNotice(error?.message || "Image generation failed."); }
    finally { setImageBusy(false); }
  };

  const downloadImage = () => {
    if (!generatedImage?.data) return;
    const anchor = document.createElement("a");
    anchor.href = "data:" + generatedImage.mimeType + ";base64," + generatedImage.data;
    anchor.download = "aurora-generated-image." + (generatedImage.mimeType === "image/jpeg" ? "jpg" : generatedImage.mimeType === "image/webp" ? "webp" : "png");
    document.body.appendChild(anchor); anchor.click(); anchor.remove();
  };

  const generateVoiceover = async () => {
    if (!authSession?.access_token) { setNotice("Sign in before generating a voiceover."); return; }
    if (!creditConsent) { setNotice("Confirm that generation may use provider credits."); return; }
    if (!voiceText.trim()) { setNotice("Write or paste the narration first."); return; }
    setAudioBusy(true); setNotice("Generating your voiceover…");
    try {
      const response = await fetch(auroraApiUrl("/api/voice"), {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + authSession.access_token },
        body: JSON.stringify({ text: voiceText.trim(), voice, delivery: "teaching" })
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || "Voice generation is not available.");
      }
      const blob = await response.blob();
      if (!blob.size || blob.size > 10 * 1024 * 1024 || (blob.type && !blob.type.includes("audio"))) {
        throw new Error("The voice provider returned an invalid audio file.");
      }
      if (audioUrl) URL.revokeObjectURL(audioUrl);
      setAudioUrl(URL.createObjectURL(blob));
      setNotice("Voiceover generated. Preview it and download it when ready.");
    } catch (error) { setNotice(error?.message || "Voiceover generation failed."); }
    finally { setAudioBusy(false); }
  };

  const generateMusic = async () => {
    if (!authSession?.access_token || !creditConsent) { setNotice("Sign in and confirm provider-credit usage first."); return; }
    const prompt = [brief.trim(), "Mood: " + mood, "Genre: " + genre, scenes.trim() ? "Arrangement: " + scenes.trim().replace(/\n/g, "; ") : ""].filter(Boolean).join("\n");
    if (prompt.length < 8) { setNotice("Describe the music style, mood and instruments first."); return; }
    setMusicBusy(true); setNotice("Generating music…");
    try {
      const response = await fetch(auroraApiUrl("/api/creative-generate"), {
        method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + authSession.access_token },
        body: JSON.stringify({ kind: "music", prompt, duration: Math.max(3, Math.min(600, Number(duration) || 30)), instrumental })
      });
      if (!response.ok) { const data = await response.json().catch(() => ({})); throw new Error(data.error || "Music generation is unavailable."); }
      const blob = await response.blob();
      if (!blob.size || blob.size > 25 * 1024 * 1024 || (blob.type && !blob.type.includes("audio"))) throw new Error("The music provider returned an invalid audio file.");
      if (musicUrl) URL.revokeObjectURL(musicUrl);
      setMusicUrl(URL.createObjectURL(blob)); setNotice("Music generated. Preview and download it when ready.");
    } catch (error) { setNotice(error?.message || "Music generation failed."); }
    finally { setMusicBusy(false); }
  };

  const generateVideo = async () => {
    if (!authSession?.access_token || !creditConsent) { setNotice("Sign in and confirm provider-credit usage first."); return; }
    const prompt = [brief.trim(), "Mood: " + mood, "Visual style: " + genre, scenes.trim() ? "Storyboard: " + scenes.trim().replace(/\n/g, "; ") : ""].filter(Boolean).join("\n").slice(0, 1000);
    if (prompt.length < 8) { setNotice("Describe the video and its scenes first."); return; }
    setVideoBusy(true); setVideoTaskId(""); setVideoStatus("SUBMITTING");
    try {
      const response = await fetch(auroraApiUrl("/api/creative-generate"), {
        method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + authSession.access_token },
        body: JSON.stringify({ kind: "video", prompt, duration: Number(duration) === 10 ? 10 : 5, aspectRatio: videoAspect })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Video generation is unavailable.");
      if (!data.taskId) throw new Error("The video provider did not return a task ID.");
      setVideoTaskId(data.taskId); setVideoStatus(data.status || "PENDING"); setNotice("Video task created. Check its status while it renders.");
    } catch (error) { setVideoStatus("FAILED"); setNotice(error?.message || "Video generation failed."); }
    finally { setVideoBusy(false); }
  };

  const checkVideoStatus = async () => {
    if (!videoTaskId || !authSession?.access_token) return;
    setVideoBusy(true);
    try {
      const response = await fetch(auroraApiUrl("/api/creative-video-task?id=" + encodeURIComponent(videoTaskId)), { headers: { Authorization: "Bearer " + authSession.access_token }, cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Could not check the video task.");
      setVideoStatus(data.status || "UNKNOWN");
      setNotice(data.status === "SUCCEEDED" ? "Video is ready to download." : data.status === "FAILED" ? "Video generation failed at the provider." : "Video is still processing. Check again later.");
    } catch (error) { setNotice(error?.message || "Could not check video status."); }
    finally { setVideoBusy(false); }
  };

  const downloadVideo = async () => {
    if (!videoTaskId || videoStatus !== "SUCCEEDED" || !authSession?.access_token) return;
    setVideoDownloadBusy(true);
    try {
      const response = await fetch(auroraApiUrl("/api/creative-video-download?id=" + encodeURIComponent(videoTaskId)), { headers: { Authorization: "Bearer " + authSession.access_token } });
      if (!response.ok) { const data = await response.json().catch(() => ({})); throw new Error(data.error || "Video download failed."); }
      const blob = await response.blob();
      if (!blob.size || blob.size > 500 * 1024 * 1024) throw new Error("The generated video file is empty or too large.");
      const url = URL.createObjectURL(blob), anchor = document.createElement("a");
      anchor.href = url; anchor.download = "aurora-generated-video.mp4"; document.body.appendChild(anchor); anchor.click(); anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 30000); setNotice("Video download started.");
    } catch (error) { setNotice(error?.message || "Video download failed."); }
    finally { setVideoDownloadBusy(false); }
  };

  const downloadMusic = () => {
    if (!musicUrl) return;
    const anchor = document.createElement("a"); anchor.href = musicUrl; anchor.download = "aurora-generated-music.mp3";
    document.body.appendChild(anchor); anchor.click(); anchor.remove();
  };

  const saveNarration = () => {
    const saved = onSaveBrief?.({ title: "Voiceover narration", content: "VOICEOVER NARRATION\n\nVoice: " + voice + "\n\n" + voiceText.trim() });
    if (saved) setNotice("Narration saved to your selected AURORA project.");
  };

  const saveImagePrompt = () => {
    const saved = onSaveBrief?.({ title: "Image generation brief", content: "IMAGE GENERATION BRIEF\n\nAspect ratio: " + imageAspect + "\n\n" + imagePrompt.trim() });
    if (saved) setNotice("Image brief saved to your selected AURORA project.");
  };

  const saveProductionBrief = () => {
    const safeTitle = title.trim() || (mode === "video" ? "Video production brief" : mode === "music" ? "Music production brief" : "Creative design brief");
    const sceneList = scenes.split("\n").map(line => line.trim()).filter(Boolean);
    const content = [
      "AURORA CREATIVE PRODUCTION BRIEF",
      "Type: " + mode,
      "Title: " + safeTitle,
      "Duration target: " + duration + " seconds",
      "Mood: " + mood,
      "Genre / visual direction: " + genre,
      "",
      "Creative direction:",
      brief.trim(),
      "",
      "Storyboard / arrangement / visual beats:",
      ...(sceneList.length ? sceneList.map((line, index) => (index + 1) + ". " + line) : ["Not specified"]),
      "",
      "Provider status: Generation remains pending until the relevant provider adapter and credentials are configured."
    ].join("\n");
    if (!projectId) { setNotice("Create or select a project first, then save this production brief."); return; }
    const saved = onSaveBrief?.({ title: safeTitle, content });
    if (saved) setNotice("Production brief saved to your selected AURORA project.");
  };

  const downloadAudio = () => {
    if (!audioUrl) return;
    const anchor = document.createElement("a");
    anchor.href = audioUrl; anchor.download = "aurora-voiceover.mp3";
    document.body.appendChild(anchor); anchor.click(); anchor.remove();
  };

  const readiness = id => {
    const item = capabilities?.[id];
    if (item?.ready) return "Configured";
    if (item?.status === "adapter-pending") return "Provider adapter pending";
    return "Credentials needed";
  };

  return <section className="clw-panel clw-wide aurora-production-studio">
    <div className="clw-heading">
      <div><p className="panel-eyebrow">AURORA CREATIVE PRODUCTION</p><h3>Production Studio</h3><p>Voiceovers, video planning, music direction and visual design briefs in one workspace.</p></div>
      <button type="button" onClick={refreshCapabilities} aria-label="Refresh creative provider status" disabled={loadingCapabilities}><RefreshCw size={15}/></button>
    </div>
    <div className="clw-tabs" role="tablist" aria-label="Creative production modes">
      {modes.map(item => { const Icon = item.icon; return <button type="button" key={item.id} className={mode === item.id ? "active" : ""} onClick={() => { setMode(item.id); setDuration(item.id === "music" ? "30" : item.id === "video" ? "5" : "30"); }}><Icon size={15}/>{item.label}</button>; })}
    </div>
    <label className="clw-help"><input type="checkbox" checked={creditConsent} onChange={event => setCreditConsent(event.target.checked)}/> I understand that generation may use credits from a connected provider.</label>
    <div className="clw-provider-links" aria-live="polite">
      <strong>Provider readiness</strong>
      <span>Image / design: {loadingCapabilities ? "Checking…" : readiness("image")}</span>
      <span>Voiceover: {loadingCapabilities ? "Checking…" : readiness("voiceover")}</span>
      <span>Video generation: {loadingCapabilities ? "Checking…" : readiness("video")}</span>
      <span>Music generation: {loadingCapabilities ? "Checking…" : readiness("music")}</span>
    </div>
    {notice && <p className="clw-notice" role="status">{notice}</p>}
    {mode === "image" && <div className="clw-grid">
      <div className="clw-panel clw-wide">
        <h4>AI image creator</h4>
        <p className="clw-help">Uses the existing Gemini image-generation endpoint. Credentials remain server-side; generated images are previewed here and downloaded only when you choose.</p>
        <label>Describe the image<textarea rows={5} maxLength={1800} value={imagePrompt} onChange={event => setImagePrompt(event.target.value)} placeholder="Describe the subject, composition, lighting, style and details…"/></label>
        <label>Image shape<select value={imageAspect} onChange={event => setImageAspect(event.target.value)}><option value="1:1">Square</option><option value="16:9">Landscape</option><option value="9:16">Portrait</option><option value="4:3">Classic landscape</option><option value="3:4">Classic portrait</option></select></label>
        <div className="clw-actions"><button className="clw-primary" onClick={generateImage} disabled={imageBusy || !creditConsent || imagePrompt.trim().length < 8}>{imageBusy ? "Generating…" : "Generate image"}</button><button onClick={downloadImage} disabled={!generatedImage}><Download size={14}/> Download image</button><button onClick={saveImagePrompt} disabled={!imagePrompt.trim() || !projectId}><Save size={14}/> Save brief</button></div>
        {generatedImage && <div className="clw-generated-image"><img src={"data:" + generatedImage.mimeType + ";base64," + generatedImage.data} alt="AURORA generated image preview"/><small>Preview only. Save or download after review.</small></div>}
      </div>
    </div>}
    {mode === "voiceover" && <div className="clw-grid">
      <div className="clw-panel clw-wide">
        <h4>Text-to-speech voiceover</h4>
        <p className="clw-help">Uses AURORA's existing server-side ElevenLabs voice route. Your text is sent only after you press Generate voiceover. The generated audio is not saved automatically.</p>
        <label>Voice<select value={voice} onChange={event => setVoice(event.target.value)}><option value="jessica">Jessica</option><option value="bella">Bella</option><option value="laura">Laura</option><option value="lucian">Lucian</option></select></label>
        <label>Narration<textarea rows={7} maxLength={2500} value={voiceText} onChange={event => setVoiceText(event.target.value)} placeholder="Write the narration for your explainer, presentation or story…"/></label>
        <div className="clw-actions"><button className="clw-primary" onClick={generateVoiceover} disabled={audioBusy || !creditConsent || voiceText.trim().length < 1}>{audioBusy ? "Generating…" : "Generate voiceover"}</button><button onClick={downloadAudio} disabled={!audioUrl}><Download size={14}/> Download MP3</button><button onClick={saveNarration} disabled={!voiceText.trim() || !projectId}><Save size={14}/> Save narration</button></div>
        {audioUrl && <audio controls preload="metadata" src={audioUrl} className="aurora-generated-audio">Your browser does not support audio playback.</audio>}
      </div>
    </div>}
    {(mode === "video" || mode === "music" || mode === "design") && <div className="clw-grid">
      <div className="clw-panel clw-wide">
        <h4>{mode === "video" ? "Video production planner" : mode === "music" ? "Music composition planner" : "Visual design planner"}</h4>
        <p className="clw-help">{mode === "video" ? "Build a structured video brief and storyboard, then submit a Runway text-to-video task when the provider is configured." : mode === "music" ? "Capture the musical direction, mood and arrangement, then generate a track with Eleven Music v2.5 when configured." : "Capture the art direction for a visual project. Use the existing AI Image Creator for image rendering when Gemini is configured."}</p>
        <label>Project title<input value={title} onChange={event => setTitle(event.target.value)} placeholder={mode === "video" ? "e.g. Cell biology explainer" : mode === "music" ? "e.g. Documentary soundtrack" : "e.g. Science exhibition poster"}/></label>
        <label>Creative direction<textarea rows={4} maxLength={3000} value={brief} onChange={event => setBrief(event.target.value)} placeholder="Describe the audience, purpose, style, message and intended result…"/></label>
        <div className="clw-grid">
          <label>Target duration (seconds)<input type="number" min={mode === "music" ? 3 : 5} max={mode === "music" ? 600 : 10} step={mode === "music" ? 1 : 5} value={duration} onChange={event => setDuration(String(Math.max(mode === "music" ? 3 : 5, Math.min(mode === "music" ? 600 : 10, Number(event.target.value) || (mode === "music" ? 30 : 5)))))}/></label>
          <label>{mode === "music" ? "Genre" : "Style"}<select value={genre} onChange={event => setGenre(event.target.value)}>{(mode === "music" ? ["Ambient","Afrobeats","Orchestral","Electronic","Acoustic","Jazz","Hip-hop","Documentary score"] : ["Cinematic","Minimal","Editorial","Educational","Photorealistic","Illustrated","3D render","Vintage"]).map(value => <option key={value}>{value}</option>)}</select></label>
        </div>
        <label>{mode === "music" ? "Mood / energy" : "Mood"}<select value={mood} onChange={event => setMood(event.target.value)}>{["Cinematic","Calm","Energetic","Hopeful","Mysterious","Playful","Serious","Inspirational"].map(value => <option key={value}>{value}</option>)}</select></label>
        {mode === "video" && <label>Video orientation<select value={videoAspect} onChange={event => setVideoAspect(event.target.value)}><option value="16:9">Landscape 16:9</option><option value="9:16">Portrait 9:16</option></select></label>}
        {mode === "music" && <label><input type="checkbox" checked={instrumental} onChange={event => setInstrumental(event.target.checked)}/> Instrumental only</label>}
        <label>{mode === "video" ? "Storyboard — one scene per line" : mode === "music" ? "Arrangement — one section per line" : "Visual elements — one per line"}<textarea rows={5} value={scenes} onChange={event => setScenes(event.target.value)} placeholder={mode === "video" ? "Opening title and establishing shot\nIntroduce the main idea\nShow the key explanation\nClosing summary" : mode === "music" ? "Intro — sparse pads\nMain theme — warm strings\nBuild — percussion enters\nOutro — gentle fade" : "Main subject and composition\nColour palette and lighting\nTypography and supporting elements"}/></label>
        {mode === "video" && <div className="clw-actions"><button className="clw-primary" onClick={generateVideo} disabled={videoBusy || !creditConsent || !brief.trim()}>{videoBusy ? "Submitting…" : "Generate video"}</button><button onClick={checkVideoStatus} disabled={!videoTaskId || videoBusy}>Check task status</button><button onClick={downloadVideo} disabled={videoStatus !== "SUCCEEDED" || videoDownloadBusy}>{videoDownloadBusy ? "Downloading…" : "Download video"}</button></div>}
        {mode === "video" && videoTaskId && <p className="clw-help" role="status">Task {videoTaskId} · {videoStatus}</p>}
        {mode === "music" && <div className="clw-actions"><button className="clw-primary" onClick={generateMusic} disabled={musicBusy || !creditConsent || !brief.trim()}>{musicBusy ? "Generating…" : "Generate music"}</button><button onClick={downloadMusic} disabled={!musicUrl}><Download size={14}/> Download MP3</button></div>}
        {mode === "music" && musicUrl && <audio controls preload="metadata" src={musicUrl} className="aurora-generated-audio">Your browser does not support audio playback.</audio>}
        <button className="clw-primary" onClick={saveProductionBrief} disabled={!brief.trim() && !scenes.trim()}> <Save size={14}/> Save production brief to project</button>
        {!projectId && <p className="clw-help">Select or create a project in the Projects tab to save your brief.</p>}
      </div>
    </div>}
  </section>;
}

export default CreativeProductionStudio;
