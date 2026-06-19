package com.example.sb402learn1;

import com.example.sb402learn1.config.NativeHints;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.ImportRuntimeHints;

@SpringBootApplication
@ImportRuntimeHints(NativeHints.class)
public class Sb402learn1Application {

  public static void main(String[] args) {
    SpringApplication.run(Sb402learn1Application.class, args);
  }
}
