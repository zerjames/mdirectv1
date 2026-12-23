package com.muamalat.mdirect.dto.response.team;

import java.time.*;
import java.util.*;

public record ActivityTrendResponse(LocalDate dateKey, int visit, int call, int total) {}
