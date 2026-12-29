# Third-party notices

Spot the Bot's own code is under the AGPL, version 3 or later. These parts by others keep their own licenses. The published site carries the full license texts in `notices.txt`.

## Published with the site

- **WebLLM 0.2.89** (`@mlc-ai/web-llm`) runs the AI on the graphics chip. Apache License 2.0. <https://github.com/mlc-ai/web-llm>
  - Its file includes parts of Apache TVM, XGrammar and the MLC tokenizers library (Apache License 2.0) and loglevel (MIT License, copyright Tim Perry).
- **wllama 4.1.0** (`@wllama/wllama`) runs the AI on the processor. MIT License. <https://github.com/ngxson/wllama>
  - Its WebAssembly file includes llama.cpp and ggml (MIT License, copyright The ggml authors). <https://github.com/ggml-org/llama.cpp>

## Downloaded by the player's browser, and only for the live AI

- **Qwen3.5 2B and 0.8B** by the Qwen team, Apache License 2.0, as converted by [MLC](https://huggingface.co/mlc-ai) and [Unsloth](https://huggingface.co/unsloth).

## Used to write the ready-made answers

- **Qwen3.5 4B** by the Qwen team, Apache License 2.0. The model isn't part of this project; `site/src/ready.js` holds answers it wrote.
