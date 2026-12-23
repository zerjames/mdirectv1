package com.muamalat.mdirect;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class MdirectApplication {
    public static void main(String[] args) {
        SpringApplication.run(MdirectApplication.class, args);
    }
}

