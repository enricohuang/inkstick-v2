@startuml
!pragma teoz true
participant Desk
participant Tray
participant Records
Desk -> Tray: Verify the printed receipt and match every signature before transferring the parcel to the archive
Tray -> Tray: Record the receipt number and preserve the complete authorization in the filing log
Tray -> Records: File the receipt
!pragma sequenceMessageSpan on
@enduml
