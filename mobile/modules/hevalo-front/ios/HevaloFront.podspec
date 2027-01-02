# Hevalo's own iPhone module that keeps the screen reader on whatever stands in front, and the clock readable over it.
Pod::Spec.new do |s|
  s.name           = 'HevaloFront'
  s.version        = '1.0.0'
  s.summary        = 'Keeps the screen reader on whatever stands in front'
  s.description    = 'Lets the screen reader find a sheet that stands over a page filling the screen'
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
