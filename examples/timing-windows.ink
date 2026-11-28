@startuml
title Pump acceptance windows
manual time-axis
robust "Pressure state" as pressure
@0 as :start
pressure is Building
@4 as :nominal
pressure is Stable
highlight :start+1 to :nominal #back:aliceblue;line:steelblue : Pressure rise
highlight :nominal to :nominal+5 #mintcream : Observe stable pressure
@10
pressure is Released
@enduml
