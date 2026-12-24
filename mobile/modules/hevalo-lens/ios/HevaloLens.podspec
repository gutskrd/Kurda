# Hevalo's own camera on an iPhone: one side or both at the same moment.
Pod::Spec.new do |s|
  s.name           = 'HevaloLens'
  s.version        = '1.0.0'
  s.summary        = 'The camera behind every page that takes a photo'
  s.description    = 'Shows the back camera, the front one or both together, and takes a photo from each at the same moment'
  s.license        = 'UNLICENSED'
  s.author         = 'Hevalo'
  s.homepage       = 'https://hevalo.app'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.frameworks = 'AVFoundation', 'AVKit', 'ImageIO'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
  s.source_files = '**/*.swift'
end
