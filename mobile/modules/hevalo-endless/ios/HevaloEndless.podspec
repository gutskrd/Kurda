# Hevalo's own iPhone view for what moves without end.
Pod::Spec.new do |s|
  s.name           = 'HevaloEndless'
  s.version        = '1.0.0'
  s.summary        = 'Keeps a view moving without the app'
  s.description    = 'Hands an endless movement to the phone, which draws every frame of it itself'
  s.license        = 'UNLICENSED'
  s.author         = 'Hevalo'
  s.homepage       = 'https://hevalo.app'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.frameworks = 'QuartzCore'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
  s.source_files = '**/*.swift'
end
