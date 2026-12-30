/* ============================================================================
   NOVACLIP — TEXT TO SPEECH, a voice track from typed words
   ============================================================================
   WHAT THIS IS, AND WHAT IT IS NOT

   Type a line, pick a voice, get a WAV you can drop into a video. That is the
   whole tool.

   It is NOT the voice changer. voice-changer.js takes audio that already
   exists — your own recording, in a project — and shapes it with a Web Audio
   graph. Nothing in the site could make a voice out of nothing, which is the
   gap a creator hits the moment they do not want to be heard on their own
   video: a narration track, a line of dialogue for a character, a caption
   read aloud for somebody who cannot read it.

   WHY IT IS A NEW FILE AND NOT PART OF THE AUDIO EDITOR

   audio-editor.js opens with a promise, in its own words: "No worker, no key,
   no upload, no network call of any kind — which is also why it works with
   the wifi off." Making speech is the opposite of that. The text has to leave
   the device, because the model that reads it is not on the device.

   Putting the two in one file would make that sentence false, and a privacy
   claim that quietly stops being true is worse than not making it. So the
   audio editor keeps its promise, this file makes a different one, and the
   two meet through a saved file: generate here, open it there.

   WHAT LEAVES THE DEVICE, SAID BEFORE IT LEAVES

   The text, and nothing else. No account name, no project, no audio. It goes
   to NovaClip's own Cloudflare Worker, which attaches the key and asks
   Google's speech model. The Worker never stores it. The panel says so above
   the button rather than in a policy page nobody opens, and privacy.html
   carries the same row — that page and this file changed in the same commit,
   which is the rule here.

   WHY WAV AND NOT MP3

   The model returns raw PCM — uncompressed samples with no container, which
   no browser will play. ai-worker.js wraps it in a WAV header and serves
   audio/wav. WAV because the header is forty-four bytes of arithmetic and
   needs no encoder; an MP3 would mean shipping one to every visitor to save
   a few megabytes on a file that is usually a few seconds long.

   THE CAP IS THE WORKER'S, NOT OURS

   ai-worker.js refuses text over 2000 characters, and this panel counts down
   to that number rather than letting somebody write an essay and meet a 413.
   A long script is several takes anyway: six lines read separately are easier
   to place against a cut than one unbroken minute.

   Depends on nova.js for the worker's address and for tr(). Mounted by
   trends-nav.js at #/voice.
   ========================================================================== */
(function () {
  'use strict';
  if (window.NC_TTS) return;

  var MAX = 2000;                 /* ai-worker.js rejects more than this */
  /* The worker's list, in its order. It refuses anything not on it, so an
     unknown name here would be a dropdown that always fails. */
  var VOICES = [
    ['Orus',   'Calm, low'],
    ['Charon', 'Warm, steady'],
    ['Zephyr', 'Light, quick'],
    ['Puck',   'Bright, playful'],
    ['Kore',   'Clear, even'],
    ['Fenrir', 'Deep, firm'],
    ['Aoede',  'Soft, lyrical'],
    ['Leda',   'Young, direct']
  ];

  var BOX = null;
  var busy = false;
  var lastUrl = '';               /* object URL of the current take */

  function t(key, fallback) {
    return (typeof window.tr === 'function' && window.tr(key)) || fallback;
  }
  function esc(s) { return window.ncEscape(s); }
  function el(sel) { return BOX ? BOX.querySelector(sel) : null; }

  function say(kind, title, detail) {
    var m = el('.nctts-say');
    if (!m) return;
    m.style.display = 'block';      /* '' hands it back to the style sheet, which says hidden */
    m.className = 'nctts-say ' + kind;
    m.innerHTML = '<b>' + esc(title) + '</b>' + (detail ? '<span>' + esc(detail) + '</span>' : '');
  }
  function clearSay() { var m = el('.nctts-say'); if (m) m.style.display = 'none'; }

  function count() {
    var ta = el('.nctts-text'), c = el('.nctts-count');
    if (!ta || !c) return;
    var n = ta.value.length;
    c.textContent = n + ' / ' + MAX;
    c.className = 'nctts-count' + (n > MAX ? ' over' : '');
    var go = el('.nctts-go');
    if (go) go.disabled = busy || n === 0 || n > MAX;
  }

  /* The worker answers with the audio itself on success and JSON on failure,
     so the content type is what decides which this is — not the status alone,
     because a proxy that rewrites a 500 into an HTML error page would
     otherwise be read as a sound file. */
  function speak() {
    if (busy) return;
    var ta = el('.nctts-text');
    var voice = el('.nctts-voice');
    var text = (ta && ta.value || '').trim();
    if (!text) return;
    if (text.length > MAX) {
      say('no', t('tts_too_long', 'That is longer than one take'),
          'The limit is ' + MAX + ' characters. Split it and read it in parts.');
      return;
    }
    var base = window.NC_AI_WORKER_URL;
    if (!base) {
      say('no', t('tts_no_worker', 'The voice service is not configured'),
          'nova.js did not load, so this page does not know where to ask.');
      return;
    }

    busy = true;
    count();
    say('wait', t('tts_working', 'Reading it…'), 'A few seconds for a short line.');

    Promise.resolve(window.ncAiHeaders ? window.ncAiHeaders() : { 'Content-Type': 'application/json' }).then(function (headers) { return fetch(base + '/tts', {
      method: 'POST',
      headers: headers,
      body: JSON.stringify({ text: text, voice: (voice && voice.value) || 'Orus' })
    }); }).then(function (res) {
      var type = res.headers.get('Content-Type') || '';
      if (!res.ok || type.indexOf('audio') < 0) {
        return res.text().then(function (body) {
          var why = '';
          if (window.ncCareCard && window.ncCareCard(res, body)) { var calm = new Error(res.headers.get('X-NovaClip-Care') === 'id' ? 'Istirahat sebentar. Suaranya bisa menunggu.' : 'Take a moment. The voice can wait.'); calm.ours = true; throw calm; }
          try { why = (JSON.parse(body) || {}).error || ''; } catch (e) {}
          throw new Error(why || ('The voice service answered ' + res.status + '.'));
        });
      }
      return res.blob();
    }).then(function (blob) {
      if (lastUrl) { try { URL.revokeObjectURL(lastUrl); } catch (e) {} }
      lastUrl = URL.createObjectURL(blob);
      var out = el('.nctts-out');
      var audio = el('.nctts-audio');
      var dl = el('.nctts-dl');
      if (audio) audio.src = lastUrl;
      if (dl) {
        dl.href = lastUrl;
        dl.download = 'novaclip-voice.wav';
      }
      if (out) out.style.display = 'flex';
      say('yes', t('tts_done', 'Done'),
          'Save it, then open it in the Audio editor to trim or fade it.');
    }).catch(function (e) {
      say('no', t('tts_failed', 'It could not read that'), String(e && e.message || e));
    }).then(function () {
      busy = false;
      count();
    });
  }

  function styles() {
    if (document.getElementById('nctts-style')) return;
    var s = document.createElement('style');
    s.id = 'nctts-style';
    s.textContent =
      '.nctts-wrap{max-width:860px}' +
      '.nctts-row{display:flex;gap:14px;flex-wrap:wrap;align-items:flex-end;margin-top:14px}' +
      '.nctts-field{display:flex;flex-direction:column;gap:6px;flex:1;min-width:180px}' +
      '.nctts-field label{font-size:.78rem;letter-spacing:.4px;opacity:.75}' +
      '.nctts-text{width:100%;min-height:132px;resize:vertical;padding:12px 14px;border-radius:12px;' +
        'font:inherit;line-height:1.5;background:rgba(255,255,255,.04);color:inherit;' +
        'border:1px solid rgba(255,255,255,.14)}' +
      '.nctts-voice{padding:10px 12px;border-radius:10px;font:inherit;background:rgba(255,255,255,.04);' +
        'color:inherit;border:1px solid rgba(255,255,255,.14)}' +
      '.nctts-count{font-size:.78rem;opacity:.6;margin-top:6px;font-variant-numeric:tabular-nums}' +
      '.nctts-count.over{color:#ff8a80;opacity:1;font-weight:700}' +
      '.nctts-go{padding:11px 22px;border:0;border-radius:24px;font-weight:800;cursor:pointer;' +
        'background:linear-gradient(90deg,#00F0FF,#4CC9F0);color:#04121a}' +
      '.nctts-go:disabled{opacity:.4;cursor:default}' +
      '.nctts-note{font-size:.82rem;line-height:1.6;opacity:.75;margin-top:14px;' +
        'border-left:2px solid rgba(255,255,255,.18);padding-left:12px}' +
      '.nctts-say{display:none;margin-top:16px;padding:12px 14px;border-radius:12px;' +
        'border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.04)}' +
      '.nctts-say b{display:block;margin-bottom:2px}' +
      '.nctts-say span{font-size:.85rem;opacity:.8}' +
      '.nctts-say.no{border-color:rgba(255,120,110,.5)}' +
      '.nctts-say.yes{border-color:rgba(60,220,170,.5)}' +
      '.nctts-out{display:none;margin-top:16px;gap:12px;align-items:center;flex-wrap:wrap}' +
      '.nctts-audio{flex:1;min-width:260px}' +
      '.nctts-dl{padding:9px 16px;border-radius:20px;text-decoration:none;font-weight:700;' +
        'border:1px solid rgba(255,255,255,.2);color:inherit}';
    document.head.appendChild(s);
  }

  function mount(box) {
    BOX = box;
    if (box.dataset.view === 'tts') return;
    box.dataset.view = 'tts';
    styles();

    var opts = VOICES.map(function (v) {
      return '<option value="' + esc(v[0]) + '">' + esc(v[0]) + ' — ' + esc(v[1]) + '</option>';
    }).join('');

    box.innerHTML =
      '<div class="nctts-wrap">' +
        '<h1>' + esc(t('tts_h', 'Text to speech')) + '</h1>' +
        '<p class="lede">' + esc(t('tts_lede',
          'Type a line and get a voice track for your video. This is not the voice changer — ' +
          'that one shapes a recording you already have. This one makes a new one.')) + '</p>' +
        '<div class="nctts-field" style="margin-top:18px">' +
          '<label for="nctts-text">' + esc(t('tts_what', 'What should it say?')) + '</label>' +
          '<textarea id="nctts-text" class="nctts-text" placeholder="' +
            esc(t('tts_ph', 'Paste one line, or one paragraph. Long scripts read better in parts.')) +
            '"></textarea>' +
          '<div class="nctts-count">0 / ' + MAX + '</div>' +
        '</div>' +
        '<div class="nctts-row">' +
          '<div class="nctts-field" style="max-width:280px">' +
            '<label for="nctts-voice">' + esc(t('tts_voice', 'Voice')) + '</label>' +
            '<select id="nctts-voice" class="nctts-voice">' + opts + '</select>' +
          '</div>' +
          '<button class="nctts-go" disabled>' + esc(t('tts_go', 'Read it')) + '</button>' +
        '</div>' +
        '<div class="nctts-say"></div>' +
        '<div class="nctts-out">' +
          '<audio class="nctts-audio" controls></audio>' +
          '<a class="nctts-dl" download="novaclip-voice.wav">' +
            esc(t('tts_save', 'Save the WAV')) + '</a>' +
        '</div>' +
        '<p class="nctts-note">' + esc(t('tts_privacy',
          'What leaves this device: the words you typed, and nothing else. No audio, no project, ' +
          'no account name. They go to NovaClip’s own server, which adds the key and asks the ' +
          'speech model, and does not keep them. Nothing is sent until you press the button.')) +
        '</p>' +
      '</div>';

    var ta = el('.nctts-text');
    if (ta) {
      ta.addEventListener('input', function () { clearSay(); count(); });
      ta.addEventListener('keydown', function (e) {
        /* Ctrl/Cmd+Enter reads it, the same shortcut the other panels use for
           their one expensive button. */
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); speak(); }
      });
    }
    var go = el('.nctts-go');
    if (go) go.addEventListener('click', speak);
    count();
  }

  window.NC_TTS = { mount: mount };
}());
