@startuml
!$manifest = {"9":"north", "2":"south", "lane":"staging", "lane":"dispatch"}
Desk -> Locker: Inspect %size($manifest) manifest entries
!foreach $key in %get_json_keys($manifest)
Locker --> Desk: Entry $key = $manifest[$key]
!endfor
!if %json_key_exists($manifest, "lane")
Desk -> Locker: Confirm $manifest.lane as %get_json_type($manifest.lane)
!endif
@enduml
