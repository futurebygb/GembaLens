/* Scope helper: every OpenCV object created through track() is deleted when fn returns or
 * throws (docs/05 section 3). Classic script: defines self.GLScope. Owner: Otto (opencvjs-expert). */
(function (root) {
  function withScope(fn) {
    var owned = [];
    var track = function (o) { owned.push(o); return o; };
    try { return fn(track); }
    finally { for (var i = owned.length - 1; i >= 0; i--) { try { owned[i].delete(); } catch (e) { /* already deleted */ } } }
  }
  root.GLScope = { withScope: withScope };
})(self);
