/* ATAMAN shared location helpers — accurate GPS capture and coordinate checks. */
(function () {
  'use strict';

  // Samar island + nearby islets (generous). Anything outside cannot be an ATAMAN tree.
  const SAMAR = { minLat: 10.9, maxLat: 12.9, minLng: 123.9, maxLng: 126.1 };
  // Catbalogan City incl. its Maqueda Bay island barangays (Basiao, Buri, Darahuway, …)
  const CATBALOGAN = { minLat: 11.62, maxLat: 11.95, minLng: 124.68, maxLng: 125.08 };

  function num(v) { const n = parseFloat(v); return isFinite(n) ? n : NaN; }

  /** A real coordinate that could be in Samar (not missing, not 0,0, not swapped). */
  function isPlausible(lat, lng) {
    const a = num(lat), b = num(lng);
    if (isNaN(a) || isNaN(b) || (a === 0 && b === 0)) return false;
    return a >= SAMAR.minLat && a <= SAMAR.maxLat && b >= SAMAR.minLng && b <= SAMAR.maxLng;
  }

  function inCatbalogan(lat, lng) {
    const a = num(lat), b = num(lng);
    return a >= CATBALOGAN.minLat && a <= CATBALOGAN.maxLat && b >= CATBALOGAN.minLng && b <= CATBALOGAN.maxLng;
  }

  /**
   * Drop-in for navigator.geolocation.getCurrentPosition that waits for a precise fix.
   * Phones report a coarse Wi-Fi/cell position first, then refine via GPS. This keeps
   * listening and returns the most accurate reading — as soon as it is within
   * `desiredAccuracy` metres, or the best one seen when `maxWait` runs out.
   * opts: { desiredAccuracy = 15, maxWait = 20000, onProgress(pos) }
   */
  function getAccuratePosition(success, error, opts) {
    const o = Object.assign({ desiredAccuracy: 15, maxWait: 20000 }, opts || {});
    if (!navigator.geolocation) {
      if (error) error({ code: 2, message: 'Geolocation is not supported on this device.' });
      return;
    }
    let best = null, done = false, watchId = null, timer = null;
    const finish = (fn, arg) => {
      if (done) return;
      done = true;
      if (watchId != null) navigator.geolocation.clearWatch(watchId);
      clearTimeout(timer);
      fn && fn(arg);
    };
    watchId = navigator.geolocation.watchPosition(pos => {
      if (!best || pos.coords.accuracy < best.coords.accuracy) {
        best = pos;
        if (typeof o.onProgress === 'function') { try { o.onProgress(pos); } catch (_) {} }
      }
      if (pos.coords.accuracy <= o.desiredAccuracy) finish(success, pos);
    }, err => {
      // Permission denied is final. Brief "unavailable"/timeout blips while the phone
      // switches from Wi-Fi to satellite positioning are not — keep waiting for a fix.
      if (err && err.code === 1) finish(error, err);
    }, { enableHighAccuracy: true, maximumAge: 0, timeout: o.maxWait });
    timer = setTimeout(() => {
      if (best) finish(success, best);
      else finish(error, { code: 3, message: 'GPS timed out. Move to an open area with a clear view of the sky and try again.' });
    }, o.maxWait + 500);
  }

  /** Short human note about a fix, e.g. "±8 m" or a warning if it looks wrong. */
  function describeFix(pos) {
    const acc = Math.round(pos.coords.accuracy || 0);
    const { latitude: lat, longitude: lng } = pos.coords;
    if (!isPlausible(lat, lng)) return `±${acc} m — this location is outside Samar; check that GPS is on`;
    if (acc > 50) return `±${acc} m — weak signal, move to an open area for a precise pin`;
    return `±${acc} m`;
  }

  window.ATAMAN_GEO = { SAMAR, CATBALOGAN, isPlausible, inCatbalogan, getAccuratePosition, describeFix };
})();
