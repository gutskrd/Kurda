# Lays out the small test project that asks Apple's accessibility audit about Hevalo (iphone-audit.sh), in the folder named.
require 'xcodeproj'

project = Xcodeproj::Project.new(File.join(ARGV.fetch(0), 'Audit.xcodeproj'))
target = project.new_target(:ui_test_bundle, 'Audit', :ios, '17.0', nil, :swift)
target.add_file_references([project.new_file(File.expand_path('Audit.swift', __dir__))])
# The library names a framework of one fixed version of the phone's system; the compiler finds the right one by itself.
target.frameworks_build_phase.files.to_a.each(&:remove_from_project)
target.build_configurations.each do |configuration|
  configuration.build_settings.update(
    'PRODUCT_BUNDLE_IDENTIFIER' => 'app.hevalo.audit',
    'GENERATE_INFOPLIST_FILE' => 'YES',
    'SWIFT_VERSION' => '5.0',
    'CODE_SIGN_IDENTITY' => '-',
    'CODE_SIGN_STYLE' => 'Manual'
  )
end
project.save

scheme = Xcodeproj::XCScheme.new
scheme.add_build_target(target)
scheme.add_test_target(target)
scheme.save_as(project.path, 'Audit')
