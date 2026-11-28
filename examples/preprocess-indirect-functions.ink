!function $ready($name, $desk = "Intake") !return $name + " ready at " + $desk
!$selected = "$ready"
!$stateName = "$state"
!$written = %set_variable_value($stateName, "Queued")
Intake -> Desk : %call_user_func($selected, "Parcel") [%get_variable_value($stateName)]
