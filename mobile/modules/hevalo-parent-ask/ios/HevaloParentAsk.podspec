# Hevalo's own iPhone module that asks a child's parent, through the system, to approve a significant app change.
Pod::Spec.new do |s|
  s.name           = 'HevaloParentAsk'
  s.version        = '1.0.0'
  s.summary        = 'Asks a parent to approve a significant app change'
  s.description    = 'Asks a parent to approve a significant app change and passes their answer back'
  s.license        = 'UNLICENSED'
  s.author         = 'Hevalo'
  s.homepage       = 'https://hevalo.app'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '6.0'
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  # The framework is newer than the oldest iPhone the app runs on, so it is linked weakly and only used where present.
  s.weak_frameworks = 'PermissionKit'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
  s.source_files = '**/*.swift'
end
