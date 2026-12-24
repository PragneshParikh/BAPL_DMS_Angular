import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterOutlet } from '@angular/router';
import { FooterComponent } from '../footer/footer.component';
import { SidebarComponent } from '../sidebar/sidebar.component';
import { TopbarComponent } from '../topbar/topbar.component';
import { ProcessShortcutsComponent } from '../process-shortcuts/process-shortcuts.component';

@Component({
  selector: 'app-employee-layout',
  standalone: true,
  imports: [CommonModule, FooterComponent, RouterOutlet, SidebarComponent, TopbarComponent, ProcessShortcutsComponent],
  templateUrl: './employee-layout.component.html',
  styleUrls: ['./employee-layout.component.scss']
})
export class EmployeeLayoutComponent {}
