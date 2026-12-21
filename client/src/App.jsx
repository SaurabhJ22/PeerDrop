import { useEffect, useRef, useState } from "react";
import socket from "./config/socket";
import { createPeerConnection } from "./utils/webrtc";
import { calculateSHA256 } from "./utils/hash";

const initialRoom = (new URLSearchParams(location.search).get("room") || "").toUpperCase();

function App() {
  const [roomId, setRoomId] = useState(initialRoom);
  const [joinInput, setJoinInput] = useState(initialRoom);
  const [users, setUsers] = useState([]);
  const [status, setStatus] = useState("Not connected to any room");
  const [selectedFile, setSelectedFile] = useState(null);
  const [peerStatus, setPeerStatus] = useState("Peer not connected");
  const [copyText, setCopyText] = useState("Copy link");
  const [online, setOnline] = useState(socket.connected);
  const relay = useRef(null);
const [receivedFileInfo, setReceivedFileInfo] = useState(null);
const [sendProgress, setSendProgress] = useState(0);
const [receiveProgress, setReceiveProgress] = useState(0);
const [transferStatus, setTransferStatus] = useState("Idle");
const [isSending, setIsSending] = useState(false);
const [hashStatus, setHashStatus] = useState("Not verified");
const [sendSpeed, setSendSpeed] = useState("0 MB/s");
const [receiveSpeed, setReceiveSpeed] = useState("0 MB/s");
  const peerConnectionRef = useRef(null);
  const dataChannelRef = useRef(null); 
  const receivedChunksRef = useRef([]);
const receivedFileInfoRef = useRef(null); 
const sendStartTimeRef = useRef(null);
const receiveStartTimeRef = useRef(null);

  const role =
    users.length > 0 && users[0] === socket.id ? "Sender" : "Receiver";

  const setupPeerConnection = (currentRoomId, isSender) => {
    const peerConnection = createPeerConnection(relay.current);
    peerConnectionRef.current = peerConnection;

    setPeerStatus("Connecting to peer…");
    setTransferStatus("Idle");
    const active = () => peerConnectionRef.current === peerConnection;
    peerConnection.onicecandidate = ({ candidate }) => {
      if (active() && candidate && socket.connected) {
        socket.emit("ice-candidate", { roomId: currentRoomId, candidate });
      }
    };
    const updateStatus = () => {
      if (!active()) return;
      const state = peerConnection.connectionState;
      if (state === "failed" || peerConnection.iceConnectionState === "failed") {
        setPeerStatus("Connection failed");
      } else if (state === "disconnected" || state === "closed") {
        setPeerStatus("Peer disconnected");
      } else if (dataChannelRef.current?.readyState === "open") {
        setPeerStatus("Data channel open");
      } else {
        setPeerStatus("Connecting to peer…");
      }
    };
    peerConnection.onconnectionstatechange = updateStatus;
    peerConnection.oniceconnectionstatechange = updateStatus;

    const attach = channel => {
      channel.binaryType = "arraybuffer";
      dataChannelRef.current = channel;
      channel.onopen = updateStatus;
      channel.onclose = () => {
        if (active()) setPeerStatus("Peer disconnected");
      };
      updateStatus();
    };
    if (isSender) {
      attach(peerConnection.createDataChannel("file-transfer"));
    } else {
      peerConnection.ondatachannel = (event) => {
        if (!active()) return;
        attach(event.channel);
        dataChannelRef.current.onmessage = async (event) => {
  if (event.data instanceof ArrayBuffer) {
    const info = receivedFileInfoRef.current;
    if (!info || !event.data.byteLength || info.bytes + event.data.byteLength > info.size) {
      event.target.close();
      return;
    }
    info.bytes += event.data.byteLength;
    receivedChunksRef.current.push(event.data);
    const receivedBytes = info.bytes;
  if (receivedFileInfoRef.current?.size) {
    setReceiveProgress(
      Math.round((receivedBytes / receivedFileInfoRef.current.size) * 100)
    );
    const elapsedSeconds = (Date.now() - receiveStartTimeRef.current) / 1000;

if (elapsedSeconds > 0) {
  const speedMbps = receivedBytes / (1024 * 1024) / elapsedSeconds;
  setReceiveSpeed(`${speedMbps.toFixed(2)} MB/s`);
}
  }
    return;
  }

  try {
    const data = JSON.parse(event.data);

    if (data.type === "file-meta") {
      receivedChunksRef.current = [];
      if (!Number.isSafeInteger(data.size) || data.size < 0 || data.size > 50 * 1024 * 1024 ||
          typeof data.name !== "string" || typeof data.mimeType !== "string") {
        event.target.close();
        return;
      }
      receivedFileInfoRef.current = { ...data, bytes: 0 };
      setHashStatus("Not verified");
      setReceivedFileInfo(data);
      setReceiveProgress(0);
      setReceiveSpeed("0 MB/s");
receiveStartTimeRef.current = Date.now();
      setTransferStatus("Receiving...");
      return;
    }

    if (data.type === "file-complete") {
      const info = receivedFileInfoRef.current;
      if (!info || info.bytes !== info.size) return;
      receivedFileInfoRef.current = null;
      const fileBlob = new Blob(receivedChunksRef.current, {
        type: info.mimeType || "application/octet-stream",
      });
const calculatedHash = await calculateSHA256(fileBlob);

if (calculatedHash === info.hash) {
  setHashStatus("Verified");
} else {
  setHashStatus("Hash mismatch");
  alert("File verification failed. The received file may be corrupted.");
  return;
}
      const downloadUrl = URL.createObjectURL(fileBlob);
      const link = document.createElement("a");

      link.href = downloadUrl;
      link.download = info.name || "received-file";
      link.click();
setTransferStatus("Transfer Complete");
      URL.revokeObjectURL(downloadUrl);
      return;
    }
  } catch {
    setTransferStatus("Could not read transfer");
  }
};
      };
    }

    return peerConnection;
  };

  useEffect(() => {
    // A candidate can arrive before the offer or while setRemoteDescription awaits.
    let pending = [];
    const resetPeer = () => {
      pending = [];
      const previous = peerConnectionRef.current;
      peerConnectionRef.current = null;
      dataChannelRef.current = null;
      previous?.close();
      receivedChunksRef.current = [];
      receivedFileInfoRef.current = null;
      setReceivedFileInfo(null);
      setTransferStatus("Idle");
      setPeerStatus("Connecting to peer…");
    };
    const applyRemote = async (pc, description) => {
      await pc.setRemoteDescription(description);
      if (pc !== peerConnectionRef.current) return;
      const queued = pending;
      pending = [];
      for (const candidate of queued) {
        if (pc !== peerConnectionRef.current) return;
        await pc.addIceCandidate(candidate);
      }
    };
    const failed = pc => {
      if (pc === peerConnectionRef.current) setPeerStatus("Connection failed");
    };
    const join = () => {
      setOnline(true);
      if (roomId) socket.emit("join-room", roomId);
    };
    socket.on("connect", join);
    socket.on("room-error", reason => {
      setRoomId("");
      setUsers([]);
      setStatus(reason);
    });
    socket.on("disconnect", () => {
      setOnline(false);
      resetPeer();
      setUsers([]);
      setStatus("Disconnected. Reconnecting…");
    });
    if (socket.connected) join();
    socket.on("room-joined", ({ roomId, users, turn }) => {
      relay.current = turn;
      setStatus(`Joined room ${roomId}`);
      setUsers(users);
    });

    socket.on("user-joined", async ({ users, turn }) => {
      relay.current = turn;
      setStatus("Receiver joined room");
      setUsers(users);

      const isSender = users[0] === socket.id;

      if (!isSender || users.length !== 2 || peerConnectionRef.current) return;
      const pc = setupPeerConnection(roomId, true);
      try {
        await pc.setLocalDescription(await pc.createOffer());
        if (pc === peerConnectionRef.current) {
          socket.emit("webrtc-offer", { roomId, offer: pc.localDescription });
        }
      } catch { failed(pc); }
    });

    socket.on("webrtc-offer", async ({ offer }) => {
      if (peerConnectionRef.current) return;
      const pc = setupPeerConnection(roomId, false);
      try {
        await applyRemote(pc, offer);
        if (pc !== peerConnectionRef.current) return;
        await pc.setLocalDescription(await pc.createAnswer());
        if (pc === peerConnectionRef.current) {
          socket.emit("webrtc-answer", { roomId, answer: pc.localDescription });
        }
      } catch { failed(pc); }
    });

    socket.on("webrtc-answer", async ({ answer }) => {
      const pc = peerConnectionRef.current;
      if (pc?.signalingState !== "have-local-offer") return;
      try { await applyRemote(pc, answer); } catch { failed(pc); }
    });

    socket.on("ice-candidate", async ({ candidate }) => {
      const pc = peerConnectionRef.current;
      if (!candidate) return;
      if (!pc?.remoteDescription) {
        if (pending.length < 64) pending.push(candidate);
        return;
      }
      try { await pc.addIceCandidate(candidate); } catch {
        // Other routes can still connect. ICE state reports overall failure.
      }
    });

    socket.on("user-left", ({ users }) => {
      resetPeer();
      setUsers(users);
    });

    return () => {
      socket.off("connect", join);
      socket.off("room-error");
      socket.off("disconnect");
      socket.off("room-joined");
      socket.off("user-joined");
      socket.off("webrtc-offer");
      socket.off("webrtc-answer");
      socket.off("ice-candidate");
      socket.off("user-left");
    };
  }, [roomId]);

  const createRoom = () => {
    const newRoomId = Array.from(crypto.getRandomValues(new Uint8Array(12)), byte => byte.toString(16).padStart(2, "0")).join("").toUpperCase();
    setRoomId(newRoomId);
    setJoinInput(newRoomId);
  };

  const joinRoom = () => {
    if (!joinInput.trim()) return;

    const formattedRoomId = joinInput.trim().toUpperCase();
    setRoomId(formattedRoomId);
  };

  const handleFileChange = (event) => {
    const file = event.target.files[0];
    if (!file) return;
    const maxFileSize = 50 * 1024 * 1024;

  if (file.size > maxFileSize) {
    alert("File size must be less than 50MB.");
    event.target.value = "";
    setSelectedFile(null);
    return;
  }


    setSelectedFile(file);
  };
const handleDrop = (event) => {
  event.preventDefault();

  const file = event.dataTransfer.files[0];
  if (!file) return;

  const maxFileSize = 50 * 1024 * 1024;

  if (file.size > maxFileSize) {
    alert("File size must be less than 50MB.");
    return;
  }

  setSelectedFile(file);
};

const handleDragOver = (event) => {
  event.preventDefault();
};
  const formatFileSize = (bytes) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };
  const sendFile = async () => {
  if (!selectedFile) return;

  if (dataChannelRef.current?.readyState !== "open") {
    alert("Data channel is not open yet.");
    return;
  }
const channel = dataChannelRef.current;
try {
setSendProgress(0);
setSendSpeed("0 MB/s");
sendStartTimeRef.current = Date.now();
setTransferStatus("Sending...");
setIsSending(true);
const fileHash = await calculateSHA256(selectedFile);
setHashStatus("Hash calculated");
channel.send(
  JSON.stringify({
    type: "file-meta",
    name: selectedFile.name,
    size: selectedFile.size,
    mimeType: selectedFile.type || "Unknown",
    hash: fileHash,
  })
);

  const chunkSize = 16 * 1024;
  let offset = 0;

  while (offset < selectedFile.size) {
    const chunk = selectedFile.slice(offset, offset + chunkSize);
    const arrayBuffer = await chunk.arrayBuffer();

    while (channel.bufferedAmount > 1024 * 1024) {
      if (channel.readyState !== "open") throw new Error("Channel closed");
      await new Promise(resolve => setTimeout(resolve, 20));
    }
    channel.send(arrayBuffer);

    offset += chunkSize;
    setSendProgress(
  Math.min(100, Math.round((offset / selectedFile.size) * 100))
);
const elapsedSeconds = (Date.now() - sendStartTimeRef.current) / 1000;

if (elapsedSeconds > 0) {
  const speedMbps = offset / (1024 * 1024) / elapsedSeconds;
  setSendSpeed(`${speedMbps.toFixed(2)} MB/s`);
}
  }

  channel.send(
    JSON.stringify({
      type: "file-complete",
    })
  );
  setTransferStatus("Transfer Complete");
  } catch {
    setTransferStatus("Transfer interrupted");
  } finally {
    setIsSending(false);
  }
};

  const shareLink = roomId ? `${window.location.origin}?room=${roomId}` : "";

  const ready = users.length === 2 && peerStatus === "Data channel open";
  const retry = users.length === 2 && ["Connection failed", "Peer disconnected"].includes(peerStatus);
  const sending = role === "Sender";
  const file = sending ? selectedFile : receivedFileInfo;
  const progress = sending ? sendProgress : receiveProgress;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(shareLink);
      setCopyText("Copied!");
      setTimeout(() => setCopyText("Copy link"), 2000);
    } catch {
      window.prompt("Copy this invite", shareLink);
    }
  };

  return <div className="shell">
    <header>
      <a href="/" className="brand"><img alt="" src="/favicon.svg" width="40"/>PeerDrop</a>
      <span className={online ? "online" : "offline"}>{online ? "Online" : "Connecting…"}</span>
    </header>
    <main>
      <section>
        <small>{roomId ? "Transfer room" : "Peer-to-peer sharing"}</small>
        <h1>{roomId ? <>Your room<br/><em>{ready ? "is paired." : "is open."}</em></> : <>Send files<br/><em>in a flash.</em></>}</h1>
        <p>{roomId ? "Keep this tab open until the download finishes. Only share the invite with someone you trust." : "Move a file between two browsers. No account needed, and no file storage on our server."}</p>
        <img className="flight" src="/flight.svg" alt=""/>
      </section>
      <article>
        {!roomId ? <>
          <h2>Send a file</h2>
          <p>Create a room and share the link with the receiver.</p>
          <button disabled={!online} onClick={createRoom}>Create Room <span aria-hidden="true">↗</span></button>
          <div className="separator">or</div>
          <form onSubmit={event => { event.preventDefault(); joinRoom(); }}>
            <label htmlFor="code">Have a room ID?</label>
            <input id="code" autoComplete="off" placeholder="Enter room ID" value={joinInput} onChange={event => setJoinInput(event.target.value)}/>
            <button className="light" disabled={!online || !joinInput.trim()}>Join Room</button>
          </form>
          {status !== "Not connected to any room" && <p role="alert">{status}</p>}
        </> : <>
          <div className="row"><h2>{users.length ? role : "Joining…"}</h2><a href="/">Leave room</a></div>
          <p role="status">{users.length === 2 ? peerStatus : online ? "Waiting for another device…" : "Reconnecting…"}</p>
          {retry && <div role="alert">
            <p>Keep both tabs open. On the receiving device, retry the connection. If it fails again, try another network.</p>
            {!sending && <button onClick={() => socket.disconnect().connect()}>Retry connection</button>}
          </div>}
          <div className="invite">
            <small>Room ID</small><code>{roomId}</code>
            <button className="light" onClick={copy}>{copyText}</button>
          </div>
          {sending && <label className="drop" onDrop={handleDrop} onDragOver={handleDragOver}>
            <input type="file" disabled={isSending} onChange={handleFileChange}/>
            <strong>{selectedFile ? "Choose a different file" : "Choose a file"}</strong> or drop it here
          </label>}
          {!sending && ready && !file && <p>Waiting for a file. The download starts after verification.</p>}
          {file && <div className="file">
            <strong>{file.name}</strong> · {formatFileSize(file.size)}
            <progress value={progress} max="100" aria-label="Transfer progress"/>
            <div className="row"><span>{progress}% · {sending ? sendSpeed : receiveSpeed}</span><span>{hashStatus}</span></div>
            <p role="status">{transferStatus}</p>
            {sending && <button onClick={sendFile} disabled={isSending || !ready}>{isSending ? "Sending…" : "Send File"}</button>}
          </div>}
        </>}
      </article>
    </main>
    <footer><span>50 MB per file</span><span>SHA-256 verification</span><a href="https://github.com/SaurabhJ22/PeerDrop">GitHub ↗</a></footer>
  </div>;
}

export default App;
