export const workletCode = `
const mkLogger = (level) => (message) => {
  console.log(\`VAD | \${level} >\`, message)
}

const log = {
  error: mkLogger("error"),
  debug: mkLogger("debug"),
  warn: mkLogger("warn"),
}

const Message = {
  AudioFrame: "AUDIO_FRAME",
  SpeechStart: "SPEECH_START",
  VADMisfire: "VAD_MISFIRE",
  SpeechEnd: "SPEECH_END",
  SpeechStop: "SPEECH_STOP",
  SpeechRealStart: "SPEECH_REAL_START",
  FrameProcessed: "FRAME_PROCESSED",
}

class Resampler {
  constructor(options) {
    this.options = options
    if (options.nativeSampleRate < 16000) {
      log.error(
        "nativeSampleRate is too low. Should have 16000 = targetSampleRate <= nativeSampleRate"
      )
    }
    this.inputBuffer = []
  }

  process(audioFrame) {
    const outputFrames = []
    for (const sample of audioFrame) {
      this.inputBuffer.push(sample)
      while (this.hasEnoughDataForFrame()) {
        const outputFrame = this.generateOutputFrame()
        outputFrames.push(outputFrame)
      }
    }
    return outputFrames
  }

  hasEnoughDataForFrame() {
    return (
      (this.inputBuffer.length * this.options.targetSampleRate) /
        this.options.nativeSampleRate >=
      this.options.targetFrameSize
    )
  }

  generateOutputFrame() {
    const outputFrame = new Float32Array(this.options.targetFrameSize)
    let outputIndex = 0
    let inputIndex = 0

    while (outputIndex < this.options.targetFrameSize) {
      let sum = 0
      let num = 0
      while (
        inputIndex <
        Math.min(
          this.inputBuffer.length,
          ((outputIndex + 1) * this.options.nativeSampleRate) /
            this.options.targetSampleRate
        )
      ) {
        const value = this.inputBuffer[inputIndex]
        if (value !== undefined) {
          sum += value
          num++
        }
        inputIndex++
      }
      outputFrame[outputIndex] = sum / num
      outputIndex++
    }

    this.inputBuffer = this.inputBuffer.slice(inputIndex)
    return outputFrame
  }
}

class Processor extends AudioWorkletProcessor {
  constructor(options) {
    super()
    this.options = options.processorOptions

    this.port.onmessage = (ev) => {
      if (ev.data === Message.SpeechStop) {
        log.debug("Worklet received speech stop message")
        this._stopProcessing = true
      }
    }

    this.resampler = new Resampler({
      nativeSampleRate: sampleRate,
      targetSampleRate: 16000,
      targetFrameSize: this.options.frameSamples,
    })
    this._stopProcessing = false
  }

  process(inputs) {
    if (this._stopProcessing) {
      return false
    }

    const r = inputs[0]
    if (r === undefined) {
      return true
    }
    const arr = r[0]
    if (arr === undefined) {
      return true
    }

    const frames = this.resampler.process(arr)
    for (const frame of frames) {
      this.port.postMessage(
        { message: Message.AudioFrame, data: frame.buffer },
        [frame.buffer]
      )
    }

    return true
  }
}

registerProcessor("vad-helper-worklet", Processor)
`;
