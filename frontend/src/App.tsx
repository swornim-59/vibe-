import React, { useEffect, useState, useRef } from 'react';
import { Terminal } from 'xterm';
import { AttachAddon } from 'xterm-addon-attach';
import 'xterm/css/xterm.css';

interface Container {
  id: string;
  image: string;
  status: string;
  memory_max: string;
}

export default function App() {
  const [containers, setContainers] = useState<Container[]>([]);
  const [id, setId] = useState('');
  const [image, setImage] = useState('/var/lib/images/alpine-rootfs');
  const [memory, setMemory] = useState('536870912');
  const [activeContainerId, setActiveContainerId] = useState<string | null>(null);
  
  const terminalRef = useRef<HTMLDivElement>(null);
  const termInstance = useRef<Terminal | null>(null);
  const wsInstance = useRef<WebSocket | null>(null);

  useEffect(() => {
    fetchContainers();
  }, []);

  const fetchContainers = async () => {
    try {
      const res = await fetch('http://localhost:8080/api/containers');
      const data = await res.json();
      if (Array.isArray(data)) setContainers(data);
    } catch (err) {
      console.error("Failed fetching database profiles", err);
    }
  };

  const createContainer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id) return;
    await fetch('http://localhost:8080/api/containers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, image, memory_max: memory, status: 'provisioned' })
    });
    setId('');
    fetchContainers();
  };

  const connectToContainer = (containerId: string) => {
    if (wsInstance.current) wsInstance.current.close();
    if (termInstance.current) termInstance.current.dispose();

    setActiveContainerId(containerId);

    const term = new Terminal({
      cursorBlink: true,
      theme: { background: '#0f172a' }
    });
    
    if (terminalRef.current) {
      term.open(terminalRef.current);
    }

    // Points to our Java multi-threaded proxy server port
    const ws = new WebSocket(`ws://localhost:8081?id=${containerId}`);
    wsInstance.current = ws;
    termInstance.current = term;

    ws.onopen = () => {
      const attachAddon = new AttachAddon(ws);
      term.loadAddon(attachAddon);
      term.focus();
    };

    ws.onclose = () => {
      term.write('\r\n\x1b[31mDisconnected from Container Daemon core channel.\x1b[0m\r\n');
      fetchContainers();
    };
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 font-sans p-8">
      <header className="mb-8 border-b border-slate-800 pb-4">
        <h1 className="text-3xl font-bold tracking-tight text-emerald-400">Custom Container Engine Console</h1>
        <p className="text-slate-400 text-sm mt-1">Multi-tier execution via Cgroups v2 namespaces & isolates</p>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="space-y-6">
          <form onSubmit={createContainer} className="bg-slate-900 border border-slate-800 rounded-lg p-6 space-y-4">
            <h2 className="text-xl font-semibold text-slate-200">Initialize Target Space</h2>
            <div>
              <label className="block text-xs uppercase tracking-wider text-slate-400 mb-1">Container Identifier</label>
              <input type="text" value={id} onChange={e => setId(e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded px-3 py-2 text-sm focus:outline-none focus:border-emerald-500" placeholder="e.g., prod-isolated-service" />
            </div>
            <div>
              <label className="block text-xs uppercase tracking-wider text-slate-400 mb-1">RootFS Extraction Path</label>
              <input type="text" value={image} onChange={e => setImage(e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded px-3 py-2 text-sm focus:outline-none focus:border-emerald-500"/>
            </div>
            <div>
              <label className="block text-xs uppercase tracking-wider text-slate-400 mb-1">Memory Limit Allocation (Bytes)</label>
              <input type="text" value={memory} onChange={e => setMemory(e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded px-3 py-2 text-sm focus:outline-none focus:border-emerald-500"/>
            </div>
            <button type="submit" className="w-full bg-emerald-600 hover:bg-emerald-500 transition-colors text-slate-950 font-bold py-2 px-4 rounded text-sm">
              Instantiate System Record
            </button>
          </form>

          <div className="bg-slate-900 border border-slate-800 rounded-lg p-6">
            <h2 className="text-xl font-semibold text-slate-200 mb-4">Active Registry State</h2>
            <div className="space-y-2 overflow-y-auto max-h-64">
              {containers.map(c => (
                <div key={c.id} className="bg-slate-950 border border-slate-800 rounded p-3 flex justify-between items-center text-sm">
                  <div>
                    <div className="font-mono text-emerald-400 font-semibold">{c.id}</div>
                    <div className="text-xs text-slate-400">Limit: {(parseInt(c.memory_max)/1024/1024).toFixed(0)}MB</div>
                  </div>
                  <div className="flex items-center space-x-3">
                    <span className={`px-2 py-0.5 rounded text-xs font-mono border ${c.status === 'running' ? 'bg-emerald-950/50 text-emerald-400 border-emerald-800' : 'bg-slate-900 text-slate-400 border-slate-700'}`}>{c.status}</span>
                    <button onClick={() => connectToContainer(c.id)} className="bg-slate-800 hover:bg-slate-700 text-xs px-3 py-1.5 rounded transition-all">Connect</button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="lg:col-span-2 flex flex-col bg-slate-900 border border-slate-800 rounded-lg overflow-hidden h-[600px]">
          <div className="bg-slate-950 px-4 py-3 border-b border-slate-800 flex items-center justify-between">
            <span className="text-sm font-mono text-slate-400">TTY Session Terminal Output</span>
            {activeContainerId && <span className="text-xs text-emerald-400 font-mono">Connected Target: {activeContainerId}</span>}
          </div>
          <div ref={terminalRef} className="flex-1 p-4 bg-slate-950 overflow-hidden" />
        </div>
      </div>
    </div>
  );
}