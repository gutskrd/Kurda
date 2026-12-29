// Plays one sound from inside the simulated phone, the way the app does ("ambient" or "playback"), and says what the
// phone thinks of its loudness and of where the sound goes.
import AVFoundation

let file = URL(fileURLWithPath: CommandLine.arguments[1])
let session = AVAudioSession.sharedInstance()
do {
  try session.setCategory(CommandLine.arguments[2] == "ambient" ? .ambient : .playback, options: .mixWithOthers)
  try session.setActive(true)
  let player = try AVAudioPlayer(contentsOf: file)
  let started = player.play()
  print("started \(started), volume \(session.outputVolume), to \(session.currentRoute.outputs.map { $0.portName })")
  RunLoop.current.run(until: Date().addingTimeInterval(2.5))
} catch {
  print("not played: \(error)")
}
