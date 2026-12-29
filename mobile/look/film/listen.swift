// Writes down what the Mac plays, through a pretended sound device that hands on whatever is played into it.
// `listen use <device>` makes everything play into it. `listen <file.wav> <device>` listens until it is interrupted, and
// says how loud the loudest moment was.
import AudioToolbox
import CoreAudio
import Foundation

enum Ear {
  nonisolated(unsafe) static var file: AudioFileID?
  nonisolated(unsafe) static var queue: AudioQueueRef?
  nonisolated(unsafe) static var frames: Int64 = 0
  nonisolated(unsafe) static var loudest: Int32 = 0
}

func must(_ code: OSStatus, _ what: String) {
  if code == noErr { return }
  print("\(what): \(code)")
  exit(1)
}

let system = AudioObjectID(kAudioObjectSystemObject)
func place(_ selector: AudioObjectPropertySelector) -> AudioObjectPropertyAddress {
  AudioObjectPropertyAddress(mSelector: selector, mScope: kAudioObjectPropertyScopeGlobal, mElement: kAudioObjectPropertyElementMain)
}

func words(_ device: AudioObjectID, _ selector: AudioObjectPropertySelector) -> String? {
  var at = place(selector)
  var said: Unmanaged<CFString>?
  var size = UInt32(MemoryLayout<Unmanaged<CFString>?>.size)
  guard AudioObjectGetPropertyData(device, &at, 0, nil, &size, &said) == noErr, let said else { return nil }
  return said.takeRetainedValue() as String
}

func devices() -> [AudioObjectID] {
  var at = place(kAudioHardwarePropertyDevices)
  var size: UInt32 = 0
  must(AudioObjectGetPropertyDataSize(system, &at, 0, nil, &size), "the devices")
  var all = [AudioObjectID](repeating: 0, count: Int(size) / MemoryLayout<AudioObjectID>.size)
  must(AudioObjectGetPropertyData(system, &at, 0, nil, &size, &all), "the devices")
  return all
}

let asked = CommandLine.arguments
guard asked.count == 3, var device = devices().first(where: { words($0, kAudioObjectPropertyName) == asked[2] }) else {
  print("No such device among \(devices().compactMap { words($0, kAudioObjectPropertyName) })")
  exit(1)
}

if asked[1] == "use" {
  for role in [kAudioHardwarePropertyDefaultOutputDevice, kAudioHardwarePropertyDefaultSystemOutputDevice, kAudioHardwarePropertyDefaultInputDevice] {
    var at = place(role)
    must(AudioObjectSetPropertyData(system, &at, 0, nil, UInt32(MemoryLayout<AudioObjectID>.size), &device), "choosing it")
  }
  exit(0)
}

var sound = AudioStreamBasicDescription(
  mSampleRate: 48000, mFormatID: kAudioFormatLinearPCM, mFormatFlags: kLinearPCMFormatFlagIsSignedInteger | kLinearPCMFormatFlagIsPacked,
  mBytesPerPacket: 4, mFramesPerPacket: 1, mBytesPerFrame: 4, mChannelsPerFrame: 2, mBitsPerChannel: 16, mReserved: 0)
must(AudioFileCreateWithURL(URL(fileURLWithPath: asked[1]) as CFURL, kAudioFileWAVEType, &sound, .eraseFile, &Ear.file), "the file")

let hear: AudioQueueInputCallback = { _, queue, part, _, _, _ in
  var frames = part.pointee.mAudioDataByteSize / 4
  if frames > 0, let file = Ear.file {
    AudioFileWritePackets(file, false, part.pointee.mAudioDataByteSize, nil, Ear.frames, &frames, part.pointee.mAudioData)
    Ear.frames += Int64(frames)
    let heard = part.pointee.mAudioData.assumingMemoryBound(to: Int16.self)
    for i in 0..<Int(frames) * 2 { Ear.loudest = max(Ear.loudest, abs(Int32(heard[i]))) }
  }
  AudioQueueEnqueueBuffer(queue, part, 0, nil)
}
must(AudioQueueNewInput(&sound, hear, nil, nil, nil, 0, &Ear.queue), "listening")
let queue = Ear.queue!
var name = Unmanaged.passRetained((words(device, kAudioDevicePropertyDeviceUID) ?? "") as CFString)
must(AudioQueueSetProperty(queue, kAudioQueueProperty_CurrentDevice, &name, UInt32(MemoryLayout<Unmanaged<CFString>>.size)), "listening to it")
for _ in 0..<8 {
  var part: AudioQueueBufferRef?
  must(AudioQueueAllocateBuffer(queue, 9600, &part), "room to listen")
  must(AudioQueueEnqueueBuffer(queue, part!, 0, nil), "room to listen")
}
must(AudioQueueStart(queue, nil), "listening")

signal(SIGINT, SIG_IGN)
let enough = DispatchSource.makeSignalSource(signal: SIGINT, queue: .main)
enough.setEventHandler {
  AudioQueueStop(queue, true)
  if let file = Ear.file { AudioFileClose(file) }
  print("loudest \(Float(Ear.loudest) / 32768)")
  exit(0)
}
enough.resume()
dispatchMain()
