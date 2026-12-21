# PeerDrop

[Live demo](https://peerdrop-production-b92912fb.up.railway.app/)

PeerDrop is a decentralized peer-to-peer file sharing application built using React, WebRTC, Socket.io, and Node.js.

Files are transferred directly between browsers without being stored on any central server, ensuring privacy and low-latency transfers.

## Features

* Direct browser-to-browser file transfer using WebRTC
* Room creation with shareable invite links
* Real-time signaling using Socket.io
* SHA-256 file integrity verification
* Transfer progress tracking
* Transfer speed monitoring
* Drag-and-drop file upload
* Automatic file download on receiver side
* Connection status monitoring
* 50 MB file size validation
* Graceful disconnect handling

## Tech Stack

### Frontend

* React
* Vite
* Socket.io Client

### Backend

* Node.js
* Express
* Socket.io

### Communication

* WebRTC Data Channels
* STUN Servers

## Project Architecture

```text
Sender Browser → Socket.io Signaling Server → Receiver Browser
                           │
                           ▼
                 WebRTC Data Channel
                           │
                           ▼
                 Direct P2P File Transfer
```

## Local Setup

### Clone Repository

```bash
git clone https://github.com/SaurabhJ22/PeerDrop.git
cd PeerDrop
```

### Backend Setup

```bash
cd server
npm install
npm start
```

### Frontend Setup

```bash
cd client
npm install
npm run dev
```

## Environment Variables

The frontend uses the current origin for Socket.IO. During local development,
Vite proxies signaling to port 5000. No frontend environment variables are required.

### Server (local development)

```env
PORT=5000
CLIENT_URL=http://localhost:5173
```

## Deployment

Build the root Dockerfile and expose the server over HTTPS. The server serves
the React build and handles signaling on the same port. Set `PORT` to the
hosting provider's assigned port (default 5000). Use `/health` for health checks.
Run one replica because room membership is stored in memory.

## Future Improvements

* Multi-peer file sharing
* End-to-end encryption
* Large file support
* Transfer resume functionality
* TURN server support

## Author

[Saurabh](https://github.com/SaurabhJ22)