// Worker-owned recording of the selected DOM video. Never captures the desktop.
;(() => {
  const start = async ({ remainingMs, byteLimit }) => {
    const root = globalThis
    const video = root.personalLibraryCapture.video()
    if (
      !video ||
      typeof video.captureStream !== 'function' ||
      typeof MediaRecorder === 'undefined'
    )
      return 'This player does not support automatic playback recording.'
    if (
      !Number.isFinite(video.duration) ||
      video.duration <= 0 ||
      video.duration * 1e3 + 1e4 > remainingMs
    )
      return 'Video duration is unavailable or exceeds the remaining recording time.'
    const mime = [
      'video/webm;codecs=vp8,opus',
      'video/webm;codecs=vp9,opus',
      'video/webm',
    ].find((type) => MediaRecorder.isTypeSupported(type))
    if (!mime)
      return 'This browser has no supported automatic recording format.'
    let stream
    try {
      video.pause()
      video.loop = false
      video.playbackRate = 1
      video.currentTime = 0
      if (video.seeking)
        await new Promise((resolve, reject) => {
          const timeout = setTimeout(() => {
            clean()
            reject(Error('seek'))
          }, 1e4)
          const clean = () => {
            clearTimeout(timeout)
            video.removeEventListener('seeked', ready)
          }
          const ready = () => {
            clean()
            resolve()
          }
          video.addEventListener('seeked', ready, { once: true })
        })
      await video.play()
      stream = video.captureStream()
      if (!stream.getVideoTracks().length || video.currentTime > 0.5) {
        stream.getTracks().forEach((track) => track.stop())
        video.pause()
        return 'The player could not provide a recordable video from the beginning.'
      }
      const recorder = new MediaRecorder(stream, {
        mimeType: mime,
        videoBitsPerSecond: 2e6,
        audioBitsPerSecond: 128e3,
      })
      const state = {
        video,
        source: video.currentSrc,
        recorder,
        chunks: [],
        bytes: 0,
        startedAt: Date.now(),
        lastTime: video.currentTime,
        progressedAt: Date.now(),
        duration: video.duration,
        audio: stream.getAudioTracks().length > 0,
        done: false,
        complete: false,
        reason: '',
        finish: () => {},
      }
      let finishing = false
      const ended = () =>
        state.finish(
          video.currentTime >= state.duration - 0.5,
          'Playback ended before the expected end.',
        )
      state.finish = (complete, reason = '') => {
        if (finishing) return
        finishing = true
        state.complete = complete
        state.reason = complete ? '' : reason
        video.removeEventListener('ended', ended, true)
        if (recorder.state !== 'inactive') recorder.stop()
      }
      recorder.ondataavailable = (event) => {
        if (!event.data.size) return
        state.bytes += event.data.size
        if (state.bytes > byteLimit) {
          state.complete = false
          state.reason = 'Playback recording exceeded the media byte limit.'
          state.chunks = []
          state.finish(false, state.reason)
        } else state.chunks.push(event.data)
      }
      recorder.onerror = () =>
        state.finish(false, 'The browser could not encode this playback.')
      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop())
        video.pause()
        state.done = true
      }
      // Read the native end position before the page's normal ended handlers
      // rewind the same player for replay. Keep the existing completion check.
      video.addEventListener('ended', ended, { once: true, capture: true })
      root.personalLibraryRecording = state
      recorder.start(1e3)
      return null
    } catch {
      stream?.getTracks().forEach((track) => track.stop())
      video.pause()
      return 'The browser blocked or could not start playback recording. Use manual recording for this post.'
    }
  }
  const poll = () => {
    const root = globalThis
    const state = root.personalLibraryRecording
    if (!state) throw Error('Recording state disappeared')
    if (!state.done) {
      const video = state.video
      if (
        !video.isConnected ||
        root.personalLibraryCapture.video() !== video ||
        video.currentSrc !== state.source
      )
        state.finish(
          false,
          'The selected playback element changed during recording.',
        )
      else if (video.error)
        state.finish(false, 'The selected video could not finish playing.')
      else if (
        video.currentTime < state.lastTime - 0.5 ||
        video.currentTime >
          state.lastTime + (Date.now() - state.progressedAt) / 1e3 + 2
      )
        state.finish(
          false,
          'Playback jumped during recording; manual review is required.',
        )
      else if (video.currentTime > state.lastTime + 0.01) {
        state.lastTime = video.currentTime
        state.progressedAt = Date.now()
      } else if (Date.now() - state.progressedAt >= 15e3)
        state.finish(false, 'Playback stalled during recording.')
      video.loop = false
      if (video.playbackRate !== 1)
        state.finish(false, 'Playback speed changed during recording.')
    }
    return {
      done: state.done,
      complete: state.complete,
      reason: state.reason,
      duration: state.duration,
      audio: state.audio,
      seconds: state.lastTime,
    }
  }
  const result = async () => {
    const state = globalThis.personalLibraryRecording
    const bytes = new Uint8Array(
      await new Blob(state.chunks, {
        type: state.recorder.mimeType,
      }).arrayBuffer(),
    )
    let binary = ''
    for (let index = 0; index < bytes.length; index += 32768)
      binary += String.fromCharCode(...bytes.subarray(index, index + 32768))
    return {
      data: btoa(binary),
      mime: state.recorder.mimeType.split(';')[0],
    }
  }
  const stop = () => {
    const root = globalThis
    root.personalLibraryRecording?.finish(false, 'Recording stopped.')
    delete root.personalLibraryRecording
  }
  globalThis.personalLibraryPlayback = { start, poll, result, stop }
})()
