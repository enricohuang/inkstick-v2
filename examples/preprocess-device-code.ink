@startuml
!$bank = %hex2dec("Ｆ")
!$slot = %mod($bank, 8)
!$group = %chr(65 + $slot)
title Device acknowledgement
participant Console
participant Packer
Console -> Packer: Inspect bank %dec2hex($bank), group $group
Packer --> Console: Confirm group code %ord($group)
@enduml
