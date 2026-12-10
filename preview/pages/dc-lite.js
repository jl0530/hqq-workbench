/* dc-lite.js — standalone renderer for the WealthIQ .dc.html design pages.
 * Supports what the pages use: {{path}} holes in text and attributes, <sc-for>, <sc-if>,
 * <helmet>, onClick-style handlers from renderVals(), setState() re-rendering.
 * Preview-only tweaks: fixed tab bars, sticky sidebars, natural page height.
 */
(function () {
  'use strict';
  var hide = document.createElement('style');
  hide.textContent = 'x-dc{display:none}';
  document.head.appendChild(hide);

  var comp = null, tpl = [], host = null, pending = false;
  var HOLE = /\{\{\s*([^}]+?)\s*\}\}/g;
  var WHOLE = /^\s*\{\{\s*([^}]+?)\s*\}\}\s*$/;

  function schedule() {
    if (pending) return;
    pending = true;
    Promise.resolve().then(function () { pending = false; render(); });
  }

  function DCLogic(props) { this.props = props || {}; this.state = {}; }
  DCLogic.prototype.setState = function (patch) {
    var p = typeof patch === 'function' ? patch(this.state, this.props) : patch;
    this.state = Object.assign({}, this.state, p);
    schedule();
  };
  DCLogic.prototype.forceUpdate = function () { schedule(); };

  function lookup(path, scopes) {
    path = String(path).trim();
    if (path === 'true') return true;
    if (path === 'false') return false;
    if (path === 'null') return null;
    if (/^-?\d+(\.\d+)?$/.test(path)) return Number(path);
    if (/^(['"]).*\1$/.test(path)) return path.slice(1, -1);
    var parts = path.split('.');
    for (var s = 0; s < scopes.length; s++) {
      var sc = scopes[s];
      if (sc && Object.prototype.hasOwnProperty.call(sc, parts[0])) {
        var v = sc[parts[0]];
        for (var i = 1; i < parts.length; i++) {
          if (v == null) return undefined;
          v = v[parts[i]];
        }
        return v;
      }
    }
    return undefined;
  }

  function interp(str, scopes) {
    return str.replace(HOLE, function (_, p) {
      var v = lookup(p, scopes);
      return v == null ? '' : String(v);
    });
  }

  function children(node, scopes) {
    var out = [];
    for (var i = 0; i < node.childNodes.length; i++) {
      out.push.apply(out, build(node.childNodes[i], scopes));
    }
    return out;
  }

  function build(node, scopes) {
    if (node.nodeType === 3) {
      return [document.createTextNode(node.nodeValue.indexOf('{{') >= 0 ? interp(node.nodeValue, scopes) : node.nodeValue)];
    }
    if (node.nodeType !== 1) return [];
    var tag = node.tagName.toLowerCase();

    if (tag === 'sc-for') {
      var m = WHOLE.exec(node.getAttribute('list') || '');
      var list = (m && lookup(m[1], scopes)) || [];
      var as = node.getAttribute('as') || 'item';
      var out = [];
      Array.prototype.forEach.call(list, function (item, idx) {
        var sc = { $index: idx };
        sc[as] = item;
        out.push.apply(out, children(node, [sc].concat(scopes)));
      });
      return out;
    }
    if (tag === 'sc-if') {
      var mv = WHOLE.exec(node.getAttribute('value') || '');
      return mv && lookup(mv[1], scopes) ? children(node, scopes) : [];
    }
    if (tag === 'helmet' || tag === 'script') return [];

    var el = node.namespaceURI && node.namespaceURI !== 'http://www.w3.org/1999/xhtml'
      ? document.createElementNS(node.namespaceURI, node.tagName)
      : document.createElement(tag);

    for (var a = 0; a < node.attributes.length; a++) {
      var name = node.attributes[a].name, val = node.attributes[a].value;
      if (/^on/i.test(name)) {
        var mh = WHOLE.exec(val);
        var fn = mh ? lookup(mh[1], scopes) : null;
        if (typeof fn === 'function') el.addEventListener(name.slice(2).toLowerCase(), fn);
        continue;
      }
      if (val.indexOf('{{') < 0) { el.setAttribute(name, val); continue; }
      var mw = WHOLE.exec(val);
      if (mw) {
        var v = lookup(mw[1], scopes);
        if (v === false || v == null) continue;
        el.setAttribute(name, v === true ? '' : String(v));
      } else {
        el.setAttribute(name, interp(val, scopes));
      }
    }
    children(node, scopes).forEach(function (c) { el.appendChild(c); });
    return [el];
  }

  function previewFixes() {
    var root = host.firstElementChild;
    if (root) {
      root.style.height = 'auto';
      root.style.minHeight = '100vh';
      root.style.overflow = 'visible';
    }
    document.querySelectorAll('nav').forEach(function (n) {
      if (n.style.position === 'absolute') { n.style.position = 'fixed'; n.style.zIndex = '5'; }
    });
    document.querySelectorAll('a[aria-label="新建日记"]').forEach(function (b) {
      b.style.position = 'fixed'; b.style.zIndex = '5';
    });
    document.querySelectorAll('aside').forEach(function (s) {
      if (window.innerWidth < 760) return;
      s.style.position = 'sticky'; s.style.top = '0'; s.style.alignSelf = 'flex-start';
      s.style.height = '100vh'; s.style.overflowY = 'auto';
    });
  }

  function render() {
    var vals = comp.renderVals() || {};
    var frag = document.createDocumentFragment();
    tpl.forEach(function (n) { build(n, [vals]).forEach(function (c) { frag.appendChild(c); }); });
    host.replaceChildren(frag);
    previewFixes();
  }

  function init() {
    var xdc = document.querySelector('x-dc');
    var script = document.querySelector('script[type="text/x-dc"]');
    if (!xdc || !script) return;
    var helmet = xdc.querySelector('helmet');
    if (helmet) {
      Array.prototype.slice.call(helmet.children).forEach(function (c) { document.head.appendChild(c); });
      helmet.remove();
    }
    tpl = Array.prototype.slice.call(xdc.childNodes);
    host = document.createElement('div');
    host.style.display = 'contents';
    xdc.replaceWith(host);

    var props = {};
    try {
      var dp = JSON.parse(script.getAttribute('data-props') || '{}');
      Object.keys(dp).forEach(function (k) {
        if (k.charAt(0) !== '$' && dp[k] && 'default' in dp[k]) props[k] = dp[k].default;
      });
    } catch (e) { /* no tweak defaults */ }

    var Comp = new Function('DCLogic', script.textContent + '\n;return Component;')(DCLogic);
    comp = new Comp(props);
    if (!comp.state) comp.state = {};
    render();
    if (typeof comp.componentDidMount === 'function') comp.componentDidMount();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
