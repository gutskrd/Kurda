# Hevalo's own iPhone module that changes the app's icon on the home screen.
Pod::Spec.new do |s|
  s.name           = 'HevaloIcon'
  s.version        = '1.0.0'
  s.summary        = 'Changes the icon on the home screen'
  s.description    = 'Puts on one of the icons packed in the app'
  s.license        = 'UNLICENSED'
  s.author         = 'Hevalo'
  s.homepage       = 'https://hevalo.app'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '6.0'
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
  s.source_files = '**/*.swift'
end
