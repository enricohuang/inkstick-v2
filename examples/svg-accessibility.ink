@startuml
!option svgTitle "Dispatch desk and receipt"
!option svgDesc "The Desk class issues a Receipt"
title Dispatch workflow
class Desk
class Receipt
Desk -- Receipt : issues
@enduml
