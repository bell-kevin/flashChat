// Finds, downloads and runs the AI model, all inside this browser.
//
// The models are the ones https://bell-kevin.github.io/ai/ uses, in the same
// order and from the same addresses. Both pages share one storage, so a phone
// that has the chatbot's model already has the game's. Keep the versions in
// step with that page: it removes saved models it doesn't use itself.
import { downloadModel } from './download.js';
import { load, save } from './phone.js';

const WEBLLM = '../vendor/web-llm-0.2.89/index.js';
const WLLAMA = '../vendor/wllama-4.1.0/index.js';
const WLLAMA_WASM = new URL('../vendor/wllama-4.1.0/wllama.wasm', import.meta.url).href;

const BIG = { id: 'Qwen3.5-2B-q4f16_1-MLC', name: 'Qwen3.5 2B', size: 'about 1 GB' };
const SMALL = { id: 'Qwen3.5-0.8B-q4f16_1-MLC', name: 'Qwen3.5 0.8B', size: 'about 450 MB' };
const SLOW = {
  id: 'cpu',
  name: 'Qwen3.5 0.8B',
  size: 'about 530 MB',
  url: 'https://huggingface.co/unsloth/Qwen3.5-0.8B-GGUF/resolve/main/Qwen3.5-0.8B-Q4_K_M.gguf',
};

// Android apps that show pages in a built-in browser view, DuckDuckGo among
// them, run graphics work on the app's own screen thread. The big model kept
// one busy long enough for Android to say it wasn't responding, so they start
// with the small one.
function inAppBrowser() {
  const agent = navigator.userAgent ?? '';
  const brands = (navigator.userAgentData?.brands ?? []).map((b) => b.brand).join(' ');
  return /Android/i.test(agent) && (/; wv\)|DuckDuckGo\//i.test(agent) || /WebView|DuckDuckGo/i.test(brands));
}

/** Whether the models can run on the graphics chip, which needs 16-bit shaders. */
export async function canUseGpu() {
  try {
    const adapter = await navigator.gpu?.requestAdapter();
    return Boolean(adapter?.features.has('shader-f16'));
  } catch {
    return false;
  }
}

// The chatbot keeps the same note under the same name, so neither page tries
// for a month to run a model that the other found too big for this browser.
const CANNOT_RUN = 'ai-assistant-skip-model';
const MONTH_MS = 30 * 86400000;

function cannotRun(model) {
  const note = load(CANNOT_RUN);
  return note?.id === model.id && note.until > Date.now();
}
const rememberCannotRun = (model) => save(CANNOT_RUN, { id: model.id, until: Date.now() + MONTH_MS });

/** An AI that hasn't replied after this long has stopped. It's generous, for old phones without a usable graphics chip. */
const REPLY_MS = 90000;
/** Two stops within this time mean that it won't hold. */
const OFTEN_MS = 5 * 60000;

const isStorageError = (e) => /quota|storage/i.test(`${e?.name} ${e?.message ?? e}`);
const isNetworkError = (e) => e?.name === 'DownloadError' || /network|failed to fetch|load failed/i.test(String(e?.message ?? e));

/**
 * A request the way WebLLM needs it. To keep the model from thinking out loud
 * first, WebLLM starts the reply with an empty thought. That has line breaks
 * in it, so a stop at the first line break would end every reply before it
 * began. cleanTry takes the thought off and keeps only the first line.
 */
export function forWebLLM({ stop, ...options }) {
  return { ...options, extra_body: { enable_thinking: false } };
}

export class Brain {
  /** 'checking', 'missing', 'saved', 'downloading', 'loading', 'ready' or 'failed'. */
  state = 'checking';
  /** Download progress in bytes. */
  done = 0;
  total = 0;
  problem = '';
  model = null;
  slow = false;
  /** Only the big model's answers pass for a person's more often than not. */
  get strong() {
    return this.model === BIG;
  }
  /** In these browsers the AI's work can make the keyboard stutter. */
  inApp = inAppBrowser();
  #run = null;
  #free = null;
  #busy = null;
  #told = 0;
  #tooBig = false;
  #stoppedAt = -Infinity;
  #listeners = new Set();

  onChange(listener) {
    this.#listeners.add(listener);
  }

  #set(changes) {
    Object.assign(this, changes);
    for (const listener of this.#listeners) listener(this);
  }

  /** Pieces arrive many times a second; the screen only needs to hear of it twice. */
  #progress(done, total) {
    const finished = done >= total;
    if (!finished && Date.now() - this.#told < 500) return;
    this.#told = Date.now();
    this.#set({ done, total, state: finished ? 'loading' : 'downloading' });
  }

  /** Works out which model this browser gets and whether it's saved here already. */
  async look() {
    const gpu = !new URLSearchParams(location.search).has('slowmode') && (await canUseGpu());
    this.slow = !gpu;
    const order = !gpu ? [SLOW] : this.#tooBig || cannotRun(BIG) ? [SMALL] : this.inApp ? [SMALL, BIG] : [BIG, SMALL];
    for (const model of order) {
      // One that's here already beats a better one that still has to be downloaded.
      if (await this.#isSaved(model).catch(() => false)) return this.#set({ model, state: 'saved' });
    }
    this.#set({ model: order[0], state: 'missing' });
  }

  async #isSaved(model) {
    if (model === SLOW) {
      const { CacheManager } = await import(WLLAMA);
      const entries = await new CacheManager().list();
      return entries.some((e) => e.metadata?.originalURL === SLOW.url && e.size === e.metadata.originalSize);
    }
    // Looked up by hand, so opening the page doesn't load 7 MB of WebLLM first.
    if (typeof caches === 'undefined' || !(await caches.has('webllm/model'))) return false;
    const cache = await caches.open('webllm/model');
    const urls = (await cache.keys()).map((r) => r.url).filter((u) => u.includes(`/${model.id}/`));
    const list = urls.find((u) => u.endsWith('/tensor-cache.json'));
    if (!list) return false;
    const files = (await (await cache.match(list)).json()).records.map((r) => new URL(r.dataPath, list).href);
    return files.every((f) => urls.includes(f));
  }

  /** Gets a model that's already on this phone running, without ever starting a download. */
  async wake() {
    if (this.state === 'checking') await this.look();
    if (this.state === 'saved' || this.state === 'loading') await this.start();
  }

  /** Downloads the model if it has to, then gets it running. */
  start() {
    // Marked as busy before anything else happens, because whoever hears of the
    // first change may ask for a start as well.
    this.#busy ??= Promise.resolve()
      .then(() => this.#start())
      .finally(() => {
        this.#busy = null;
      });
    return this.#busy;
  }

  async #start() {
    if (this.state === 'ready') return;
    if (this.state === 'checking') await this.look();
    this.#set({ state: this.state === 'saved' ? 'loading' : 'downloading', done: 0, total: 0, problem: '' });
    try {
      await (this.model === SLOW ? this.#startSlow() : this.#startFast(this.model));
      navigator.storage?.persist?.().catch(() => {});
      this.#set({ state: 'ready' });
    } catch (error) {
      console.warn(`${this.model.name} did not start`, error);
      if (this.model !== BIG || isStorageError(error) || isNetworkError(error)) {
        this.#set({ state: 'failed', problem: this.#explain(error) });
        return;
      }
      // It's here but can't run, most likely for lack of memory. The small one
      // needs its own download, so that waits for a tap unless it's here too.
      rememberCannotRun(BIG);
      this.#tooBig = true;
      await this.look();
      if (this.state === 'saved') return this.#start();
      this.#set({ problem: 'The bigger AI couldn’t start in this browser. The smaller one usually can.' });
    }
  }

  #explain(error) {
    if (isNetworkError(error)) {
      return 'The download keeps stopping. Check the connection. A VPN, ad blocker or private DNS can also block huggingface.co, where the AI comes from.';
    }
    if (isStorageError(error)) return "This browser doesn't have enough room to save the AI. Freeing up space on the phone usually helps.";
    return "The AI couldn't start in this browser. It may not have enough memory for it.";
  }

  async #startFast(model) {
    const webllm = await import(WEBLLM);
    const appConfig = { ...webllm.prebuiltAppConfig, cacheBackend: 'cache' };
    const record = appConfig.model_list.find((m) => m.model_id === model.id);
    if (!(await this.#isSaved(model).catch(() => false))) {
      this.#set({ state: 'downloading' });
      this.#told = 0;
      await downloadModel(record.model, (done, total) => this.#progress(done, total));
    }
    this.#set({ state: 'loading' });
    const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
    try {
      // WebLLM would wait forever for a worker that never started.
      const broken = new Promise((_, reject) => {
        worker.addEventListener('error', (e) => reject(new Error(`The worker failed: ${e.message}`)));
      });
      const engine = await Promise.race([webllm.CreateWebWorkerMLCEngine(worker, model.id, { appConfig }), broken]);
      this.#run = (options) => engine.chat.completions.create(forWebLLM(options));
      this.#free = () => worker.terminate();
    } catch (e) {
      worker.terminate();
      throw e instanceof Error ? e : new Error(String(e));
    }
  }

  async #startSlow() {
    const { Wllama, LoggerWithoutDebug } = await import(WLLAMA);
    const wllama = new Wllama({ default: WLLAMA_WASM }, { logger: LoggerWithoutDebug });
    try {
      await wllama.loadModelFromUrl(SLOW.url, {
        n_ctx: 2048,
        n_gpu_layers: 0,
        progressCallback: ({ loaded, total }) => total && this.#progress(loaded, total),
      });
    } catch (e) {
      wllama.exit().catch(() => {});
      throw e;
    }
    this.#run = (options) => wllama.createChatCompletion({ ...options, chat_template_kwargs: { enable_thinking: false } });
    this.#free = () => wllama.exit();
  }

  /** One try at an answer. */
  async ask(messages, sampling) {
    const reply = await this.#request({ messages, ...sampling, stop: ['\n'] });
    return reply.choices[0].message.content;
  }

  /** The likeliest first words of a reply, with how likely each was. */
  async check(messages) {
    const reply = await this.#request({ messages, temperature: 1, top_p: 1, max_tokens: 1, logprobs: true, top_logprobs: 5 });
    return reply.choices[0].logprobs?.content?.[0]?.top_logprobs ?? [];
  }

  async #request(options) {
    const run = this.#run;
    if (!run) throw new Error('The AI is asleep');
    let timer;
    const tooLong = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('The AI took too long')), REPLY_MS);
    });
    try {
      return await Promise.race([run(options), tooLong]);
    } catch (error) {
      if (run === this.#run) this.#stopped(error);
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }

  // Phones take the graphics chip away from a page now and then, for example
  // while the screen is locked. The model is still saved, so it can be woken
  // again. If that keeps happening, it's left alone until somebody asks.
  #stopped(error) {
    console.warn(`${this.model.name} stopped`, error);
    this.#putAway();
    const often = Date.now() - this.#stoppedAt < OFTEN_MS;
    this.#stoppedAt = Date.now();
    this.#set(often ? { state: 'failed', problem: 'The AI keeps stopping. This phone may not have enough memory for it right now.' } : { state: 'saved' });
  }

  async #putAway() {
    const free = this.#free;
    this.#run = this.#free = null;
    try {
      await free?.();
    } catch {
      // It was gone already.
    }
  }

  /** Takes the saved model off this phone. */
  async remove() {
    await this.#putAway();
    if (this.slow) {
      const { CacheManager } = await import(WLLAMA);
      const manager = new CacheManager();
      for (const e of await manager.list()) if (e.metadata?.originalURL === SLOW.url) await manager.delete(e.name);
    } else {
      const { deleteModelAllInfoInCache, prebuiltAppConfig } = await import(WEBLLM);
      for (const m of [BIG, SMALL]) await deleteModelAllInfoInCache(m.id, { ...prebuiltAppConfig, cacheBackend: 'cache' }).catch(() => {});
    }
    await this.look();
  }
}
