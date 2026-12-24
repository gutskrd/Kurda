# Hevalo's own iPhone module that shows and photographs with the front and the back camera at the same moment.
Pod::Spec.new do |s|
  s.name           = 'HevaloRubiru'
  s.version        = '1.0.0'
  s.summary        = 'Two cameras at once'
  s.description    = 'Shows the back and the front camera together and takes both photos at the same moment'
  s.license        = 'UNLICENSED'
  s.author         = 'Hevalo'
  s.homepage       = 'https://hevalo.app'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.frameworks = 'AVFoundation'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
  s.source_files = '**/*.swift'
end
