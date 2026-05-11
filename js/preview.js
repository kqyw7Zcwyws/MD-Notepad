/* ============================================
   MD Notepad — Preview Engine
   Markdown + LaTeX + Syntax Highlighting
   ============================================ */

export class Preview {
  constructor(container) {
    this.container = container;
    this.contentEl = container.querySelector('.preview-content') || container;
    this._renderTimer = null;
    this._debounceMs = 250;
    this._initialized = false;
    this._initPromise = this._init();
  }

  async _init() {
    // Wait for marked, katex, and hljs to be available
    await this._waitForLibraries();
    this._configureMarked();
    this._initialized = true;
  }

  _waitForLibraries() {
    return new Promise((resolve) => {
      const check = () => {
        if (window.marked && window.katex && window.hljs) {
          resolve();
        } else {
          setTimeout(check, 100);
        }
      };
      check();
    });
  }

  _configureMarked() {
    const renderer = new marked.Renderer();

    // Custom code block renderer with highlight.js
    renderer.code = function ({ text, lang }) {
      let highlighted;
      if (lang && hljs.getLanguage(lang)) {
        try {
          highlighted = hljs.highlight(text, { language: lang }).value;
        } catch {
          highlighted = marked.Renderer.prototype.code.call(this, { text, lang });
          return highlighted;
        }
      } else {
        try {
          highlighted = hljs.highlightAuto(text).value;
        } catch {
          highlighted = escapeHtml(text);
        }
      }
      const langAttr = lang ? ` data-lang="${escapeHtml(lang)}"` : '';
      return `<pre${langAttr}><code class="hljs${lang ? ` language-${escapeHtml(lang)}` : ''}">${highlighted}</code></pre>`;
    };

    // Task list support (GFM)
    renderer.listitem = function ({ text, task, checked }) {
      if (task) {
        const checkboxHtml = `<input type="checkbox" disabled ${checked ? 'checked' : ''}>`;
        // Remove the default checkbox that marked adds
        const cleanedText = text.replace(/^<input[^>]*>\s*/, '');
        return `<li class="task-list-item">${checkboxHtml} ${cleanedText}</li>\n`;
      }
      return `<li>${text}</li>\n`;
    };

    // Configure marked
    marked.setOptions({
      renderer: renderer,
      gfm: true,
      breaks: false,
      pedantic: false,
      async: false,
    });
  }

  /**
   * Process LaTeX in markdown text before parsing
   * Handles $...$ for inline and $$...$$ for display math
   */
  _processLatex(html) {
    // Process display math $$...$$
    html = html.replace(/\$\$([^$]+?)\$\$/g, (match, tex) => {
      try {
        return katex.renderToString(tex.trim(), {
          displayMode: true,
          throwOnError: false,
          trust: true,
        });
      } catch (e) {
        return `<span class="katex-error" title="${escapeHtml(e.message)}">${escapeHtml(match)}</span>`;
      }
    });

    // Process inline math $...$  (but not $$ or currency-like $10)
    html = html.replace(/(?<!\$)\$(?!\$)(?!\d)(.+?)(?<!\$)\$(?!\$)/g, (match, tex) => {
      try {
        return katex.renderToString(tex.trim(), {
          displayMode: false,
          throwOnError: false,
          trust: true,
        });
      } catch (e) {
        return `<span class="katex-error" title="${escapeHtml(e.message)}">${escapeHtml(match)}</span>`;
      }
    });

    return html;
  }

  /**
   * Render markdown text to HTML
   */
  async render(text) {
    if (!this._initialized) {
      await this._initPromise;
    }

    // First, protect LaTeX blocks from markdown parsing
    const latexBlocks = [];
    let processedText = text;

    // Protect display math $$...$$
    processedText = processedText.replace(/\$\$([\s\S]+?)\$\$/g, (match) => {
      const placeholder = `%%LATEX_BLOCK_${latexBlocks.length}%%`;
      latexBlocks.push(match);
      return placeholder;
    });

    // Protect inline math $...$
    processedText = processedText.replace(/(?<!\$)\$(?!\$)(?!\d)(.+?)(?<!\$)\$(?!\$)/g, (match) => {
      const placeholder = `%%LATEX_INLINE_${latexBlocks.length}%%`;
      latexBlocks.push(match);
      return placeholder;
    });

    // Parse markdown
    let html = marked.parse(processedText);

    // Restore LaTeX blocks and render them
    html = html.replace(/%%LATEX_BLOCK_(\d+)%%/g, (_, index) => {
      const original = latexBlocks[parseInt(index)];
      const tex = original.replace(/^\$\$|\$\$$/g, '').trim();
      try {
        return katex.renderToString(tex, {
          displayMode: true,
          throwOnError: false,
          trust: true,
        });
      } catch (e) {
        return `<span class="katex-error" title="${escapeHtml(e.message)}">${escapeHtml(original)}</span>`;
      }
    });

    html = html.replace(/%%LATEX_INLINE_(\d+)%%/g, (_, index) => {
      const original = latexBlocks[parseInt(index)];
      const tex = original.replace(/^\$|\$$/g, '').trim();
      try {
        return katex.renderToString(tex, {
          displayMode: false,
          throwOnError: false,
          trust: true,
        });
      } catch (e) {
        return `<span class="katex-error" title="${escapeHtml(e.message)}">${escapeHtml(original)}</span>`;
      }
    });

    return html;
  }

  /**
   * Update preview with debounce
   */
  update(text) {
    clearTimeout(this._renderTimer);
    this._renderTimer = setTimeout(async () => {
      const html = await this.render(text);
      this.contentEl.innerHTML = html;
    }, this._debounceMs);
  }

  /**
   * Update preview immediately
   */
  async updateNow(text) {
    clearTimeout(this._renderTimer);
    const html = await this.render(text);
    this.contentEl.innerHTML = html;
  }

  /**
   * Get rendered HTML (for export)
   */
  getRenderedHTML() {
    return this.contentEl.innerHTML;
  }

  /**
   * Generate full standalone HTML document
   */
  async getExportHTML(text, title = 'Untitled') {
    const html = await this.render(text);
    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(title)}</title>
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16/dist/katex.min.css">
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/highlightjs/cdn-release@11/build/styles/github.min.css">
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif;
      max-width: 800px;
      margin: 0 auto;
      padding: 32px;
      line-height: 1.7;
      color: #24292f;
    }
    h1, h2 { border-bottom: 1px solid #d0d7de; padding-bottom: 0.3em; }
    code { background: #f6f8fa; padding: 0.2em 0.4em; border-radius: 6px; font-size: 85%; }
    pre { background: #f6f8fa; padding: 16px; border-radius: 6px; overflow: auto; }
    pre code { background: none; padding: 0; }
    blockquote { border-left: 4px solid #dfe2e5; padding: 0 16px; color: #6a737d; margin: 0 0 16px; }
    table { border-collapse: collapse; }
    th, td { border: 1px solid #d0d7de; padding: 8px 16px; }
    th { background: #f6f8fa; }
    img { max-width: 100%; }
    .task-list-item { list-style: none; }
    .task-list-item input { margin-right: 8px; }
  </style>
</head>
<body>
${html}
</body>
</html>`;
  }
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}
