@startuml
title Inspection codes
!pragma svgSize <U+03A9> XX
!pragma svgSize <U+004D> I
!pragma svgSize AB IV
class "Dial ΩΩ" as Dial {
  code: MMM
  series: AB
}
class Receipt
Dial -- Receipt : record Ω
@enduml
