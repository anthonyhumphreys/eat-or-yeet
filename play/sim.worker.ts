import { simulate, type Request, type Reply } from "./engine";
self.onmessage = ({ data }: MessageEvent<Request>) => {
  const response: Reply = { id: data.id, run: simulate(data.plan) };
  self.postMessage(response);
};
