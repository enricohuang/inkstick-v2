!$next = 5
!function $ticket($prefix, $number)
!local $label = $prefix + "-" + $number
!return $label
!endfunction
!function $following($number) !return $number + 1
Intake -> Review : $ticket("Route", $next)
Review --> Intake : $ticket("Route", $following($next))
